/**
 * Test data and fakes of the listening session tests: listening materials, a controllable speech
 * player (`vi.mock` of `useSpeechPlayer` returns `fakeUseSpeechPlayer`), a stand-in for the
 * reader's word card, and the clean-up of every listening run a test may create.
 */
import { defineComponent, h, ref, type PropType } from 'vue';
import { vi } from 'vitest';
import type {
  SpeechPlayer,
  SpeechPlayOptions,
  SpeechResult,
} from 'src/composables/practice/sessions/useSpeechPlayer';
import type { DictionaryEntry } from 'src/models/learning';
import type {
  DictationResult,
  ListeningMaterialDetail,
  ListeningSentence,
  SentenceDiff,
  SentenceErrorItem,
} from 'src/models/practice-listening';
import { releaseRun } from 'src/services/practice/shared/active-runs';

export const MATERIAL_ID = 45;

const SAMPLE_SENTENCES = [
  'Jiang Chen opened the door.',
  'The wind was cold outside.',
  'He looked at the empty street.',
  'Then Jiang Chen walked home.',
];

/** Sentence `ordinal` (1-based) of the sample material; ids are 100 + ordinal. */
export function makeListeningSentence(
  ordinal: number,
  overrides: Partial<ListeningSentence> = {},
): ListeningSentence {
  return {
    id: 100 + ordinal,
    ordinal,
    textEn: SAMPLE_SENTENCES[ordinal - 1] ?? `Sentence number ${ordinal} is here.`,
    textZh: `第 ${Math.ceil(ordinal / 2)} 段原文。`,
    paragraphKey: String(Math.ceil(ordinal / 2)),
    dictationAttempts: 0,
    inErrorBook: false,
    ...overrides,
  };
}

/** A chapter material of `count` sentences whose names are "jiang" and "chen". */
export function makeMaterialDetail(
  count = 4,
  overrides: Partial<ListeningMaterialDetail> = {},
): ListeningMaterialDetail {
  return {
    id: MATERIAL_ID,
    sourceType: 'chapter',
    title: 'Chapter One',
    bookId: 'book-1',
    chapterId: 'chapter-1',
    bookTitle: 'Sample novel',
    sentenceCount: count,
    wordCount: count * 6,
    createdAt: '2026-11-27T08:00:00.000Z',
    progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
    sentences: Array.from({ length: count }, (_, index) => makeListeningSentence(index + 1)),
    names: ['jiang', 'chen'],
    ...overrides,
  };
}

export function makeSentenceError(
  ordinal: number,
  materialId: number,
  materialTitle: string,
): SentenceErrorItem {
  return {
    ...makeListeningSentence(ordinal, {
      id: materialId * 1000 + ordinal,
      dictationAttempts: 1,
      dictationLast: 0.5,
      dictationBest: 0.5,
      lastInput: 'the door',
      inErrorBook: true,
    }),
    materialId,
    materialTitle,
    dictatedAt: '2026-11-27T09:00:00.000Z',
    dictatedDate: '2026-11-27',
  };
}

/** The diff of "jiang chen opend the" against sentence 1. */
const SAMPLE_DIFF: SentenceDiff = {
  tokens: [
    { text: 'Jiang', status: 'given' },
    { text: 'Chen', status: 'given' },
    { text: 'opend', status: 'wrong', expected: 'opened' },
    { text: 'the', status: 'match' },
    { text: 'door', status: 'missing' },
    { text: 'now', status: 'extra' },
  ],
  matched: 1,
  total: 3,
  accuracy: 1 / 3,
};

export function makeDictationResult(
  sentence: ListeningSentence,
  accuracy = SAMPLE_DIFF.accuracy,
): DictationResult {
  return {
    sentence: {
      ...sentence,
      dictationAttempts: sentence.dictationAttempts + 1,
      dictationLast: accuracy,
      dictationBest: Math.max(sentence.dictationBest ?? 0, accuracy),
      lastInput: 'jiang chen opend the now',
      inErrorBook: accuracy < 1,
    },
    diff: { ...SAMPLE_DIFF, accuracy },
  };
}

export const SAMPLE_ENTRY: DictionaryEntry = {
  id: 7,
  headword: 'open',
  matchedForm: 'opened',
  phoneticUk: '/ˈəʊpən/',
  definitionZh: 'v. 打开',
  partsOfSpeech: ['v'],
  tags: ['ielts'],
  isIelts: true,
  audio: [],
};

// ---------------------------------------------------------------------------------------------
// Speech player

interface FakePlay {
  url: string;
  rate: number | undefined;
  resolve: (result: SpeechResult) => void;
}

/** Shared by every fake player of a test (the session's and those of looked-up words). */
export const speech = {
  plays: [] as FakePlay[],
  /** Result every new play gets at once; `'manual'` leaves it pending for the test. */
  mode: 'ended' as SpeechResult | 'manual',
  errorCode: 'tts_unavailable',
  pending: null as FakePlay | null,
  isPlaying: ref(false),
  lastErrorCode: ref(''),
  stop: vi.fn<() => void>(),
  prefetch: vi.fn<(urls: string[]) => void>(),
};

export function resetSpeech(): void {
  speech.plays = [];
  speech.mode = 'ended';
  speech.errorCode = 'tts_unavailable';
  speech.pending = null;
  speech.isPlaying.value = false;
  speech.lastErrorCode.value = '';
  speech.stop.mockClear();
  speech.prefetch.mockClear();
}

/** Resolves the pending play (the newest one) with `result`. */
export function finishPlay(result: SpeechResult = 'ended'): void {
  speech.pending?.resolve(result);
}

function startPlay(url: string, options: SpeechPlayOptions): Promise<SpeechResult> {
  speech.pending?.resolve('cancelled');
  return new Promise((resolve) => {
    const play: FakePlay = {
      url,
      rate: options.rate,
      resolve: (result) => {
        if (speech.pending === play) {
          speech.pending = null;
          speech.isPlaying.value = false;
        }
        speech.lastErrorCode.value = result === 'error' ? speech.errorCode : '';
        resolve(result);
      },
    };
    speech.plays.push(play);
    speech.pending = play;
    speech.isPlaying.value = true;
    if (speech.mode !== 'manual') play.resolve(speech.mode);
  });
}

export function fakeUseSpeechPlayer(): SpeechPlayer {
  return {
    play: (url, options = {}) => startPlay(url, options),
    stop: () => {
      speech.stop();
      speech.pending?.resolve('cancelled');
    },
    prefetch: (urls) => speech.prefetch(urls),
    isPlaying: speech.isPlaying,
    lastErrorCode: speech.lastErrorCode,
  };
}

// ---------------------------------------------------------------------------------------------
// Word card stand-in (the real card belongs to another task and needs more services)

export const wordCard = { open: vi.fn<(event: Event) => void>() };

export const WordCardStub = defineComponent({
  name: 'WordCardStub',
  props: {
    entry: { type: Object as PropType<DictionaryEntry | null>, default: null },
    context: { type: Object as PropType<{ word: string } | null>, default: null },
    loading: { type: Boolean, default: false },
    error: { type: String, default: '' },
  },
  emits: ['playAudio'],
  setup(props, { expose, emit }) {
    expose({ open: (event: Event) => wordCard.open(event) });
    return () =>
      h('div', { class: 'word-card-stub' }, [
        h('span', { class: 'word-card-stub__word' }, props.context?.word ?? ''),
        h('span', { class: 'word-card-stub__entry' }, props.entry?.headword ?? ''),
        h('span', { class: 'word-card-stub__state' }, props.loading ? 'loading' : props.error),
        h('button', {
          class: 'word-card-stub__play',
          onClick: () => emit('playAudio', props.context?.word ?? '', 'en-US'),
        }),
      ]);
  },
});

// ---------------------------------------------------------------------------------------------
// Runs and keys

const RUN_KEYS = [
  `listening:${MATERIAL_ID}:marking`,
  `listening:${MATERIAL_ID}:dictation`,
  `listening:${MATERIAL_ID}:playback`,
  'listening:errors:dictation',
];

/** Disposes every run a listening test can create (the registry outlives a test). */
export function releaseListeningRuns(): void {
  RUN_KEYS.forEach(releaseRun);
}

/** A key press on the page (target: the body), as the shortcut listener sees it. */
export function pressKey(key: string, init: KeyboardEventInit = {}): void {
  const code = /^\d$/.test(key) ? `Digit${key}` : key;
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...init }),
  );
  document.body.dispatchEvent(
    new KeyboardEvent('keyup', { key, code, bubbles: true, cancelable: true, ...init }),
  );
}

/** A `fetch` stand-in that answers `GET /api/tts/health` with `{ ok }`. */
export function fakeHealthFetch(ok = true): () => Promise<Response> {
  return () => Promise.resolve(new Response(JSON.stringify({ ok }), { status: 200 }));
}
