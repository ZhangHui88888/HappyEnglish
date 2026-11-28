import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import type { LearnerWordItem, PagedResult } from 'src/models/practice';
import type { ListeningMaterialDetail } from 'src/models/practice-listening';
import TypingSessionView from 'src/pages/practice-session/typing/TypingSessionView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { CUSTOM_TYPING_STORAGE_KEY } from 'src/services/practice/typing/custom-words';
import { parseTypingTarget, typingRunKey } from 'src/services/practice/typing/typing-target';
import { makeLearnerState, makePracticeWord, makeSession } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const START = new Date(2026, 10, 28, 9, 0, 0).getTime();
const ERRORS = { source: 'errors', mode: 'normal' };

let mounted: MountedPractice | undefined;
let warn: ReturnType<typeof vi.spyOn>;
const runKeys = new Set<string>();

/** Bumping it re-creates the session view inside the same app, as a layout switch does. */
const generation = ref(0);
const LayoutHost = defineComponent({
  name: 'LayoutHost',
  setup: () => () => h(TypingSessionView, { key: generation.value }),
});

function errorPage(headwords: string[]): PagedResult<LearnerWordItem> {
  return {
    items: headwords.map((headword) => ({
      wordKey: headword,
      headword,
      definition: '',
      state: makeLearnerState({ wordKey: headword }),
    })),
    total: headwords.length,
    page: 1,
    pageSize: headwords.length,
  };
}

function material(sentences: string[]): ListeningMaterialDetail {
  return {
    id: 12,
    sourceType: 'custom',
    title: 'A walk',
    sentenceCount: sentences.length,
    wordCount: 0,
    createdAt: '2026-11-27T08:00:00.000Z',
    progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
    names: [],
    sentences: sentences.map((textEn, index) => ({
      id: index + 1,
      ordinal: index + 1,
      textEn,
      textZh: '',
      dictationAttempts: 0,
      inErrorBook: false,
    })),
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  vi.mocked(PracticeApi.listErrorWords).mockReset();
  vi.mocked(PracticeApi.listErrorWords).mockResolvedValue(errorPage(['cat', 'dog']));
  vi.mocked(PracticeApi.startActivitySession).mockReset();
  vi.mocked(PracticeApi.startActivitySession).mockResolvedValue({
    session: makeSession({ kind: 'typing' }),
  });
  vi.mocked(PracticeApi.getChapterWords).mockReset();
  vi.mocked(PracticeListeningApi.getMaterial).mockReset();
  window.sessionStorage.clear();
  warn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  runKeys.forEach(releaseRun);
  runKeys.clear();
  warn.mockRestore();
  vi.useRealTimers();
});

async function open(query: Record<string, string>): Promise<HTMLElement> {
  const target = parseTypingTarget(query);
  if (target) runKeys.add(typingRunKey(target));
  mounted = mountPractice(LayoutHost, {
    route: { path: '/practice/session/typing', query },
  });
  await flushPromises();
  return mounted.host;
}

const host = (): HTMLElement => {
  if (!mounted) throw new Error('not mounted');
  return mounted.host;
};

function captureInput(): HTMLInputElement {
  const input = host().querySelector<HTMLInputElement>('.typing-capture');
  if (!input) throw new Error('no capture input');
  return input;
}

/** What the browser does for each key: the character lands after the one-space sentinel. */
async function typeText(text: string): Promise<void> {
  const input = captureInput();
  for (const character of text) {
    input.value = ` ${character}`;
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: character }));
  }
  await flushPromises();
}

async function backspace(): Promise<void> {
  const input = captureInput();
  input.value = '';
  input.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward' }));
  await flushPromises();
}

async function keydown(key: string, target: Element | null = captureInput()): Promise<void> {
  target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  await flushPromises();
}

const at = (ms: number): void => {
  vi.setSystemTime(START + ms);
};

const characterClasses = (): string[] =>
  [...host().querySelectorAll('.typing-text__char')].map((element) =>
    element.className.replace('typing-text__char typing-text__char--', ''),
  );

function figure(label: string): string | undefined {
  const tile = [...host().querySelectorAll('.typing-stat')].find(
    (element) => element.querySelector('.typing-stat__label')?.textContent?.trim() === label,
  );
  return tile?.querySelector('.typing-stat__value')?.textContent?.trim();
}

const progressLabel = (): string | undefined =>
  host().querySelector('.practice-session-shell__progress-label')?.textContent?.trim();

function button(label: string): HTMLButtonElement {
  const found = [...host().querySelectorAll<HTMLButtonElement>('button')].find(
    (element) =>
      element.getAttribute('aria-label') === label || element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
}

const intlifyWarnings = (): string[] =>
  warn.mock.calls
    .flat()
    .filter((entry: unknown) => String(entry).includes('[intlify]'))
    .map(String);

describe('typing session: normal mode', () => {
  it('types up to 100 random mistake words with the IELTS line and the next key lit', async () => {
    await open(ERRORS);
    expect(PracticeApi.listErrorWords).toHaveBeenCalledWith({ sample: 100 });
    expect(host().querySelector('.practice-session-shell__title')?.textContent).toBe(
      'Mistake words',
    );
    expect(host().querySelector('.typing-text')?.textContent).toBe('cat dog');
    expect(host().textContent).toContain(
      'IELTS computer-delivered writing: aim for 30 WPM or more',
    );
    expect(host().querySelector('.typing-keyboard__key--next')?.getAttribute('data-key')).toBe(
      'KeyC',
    );
    expect(progressLabel()).toBe('0 / 7');
    expect(intlifyWarnings()).toEqual([]);
  });

  it('marks right, wrong and current characters from input events; Backspace corrects', async () => {
    await open(ERRORS);
    await typeText('cu');
    expect(characterClasses().slice(0, 3)).toEqual(['correct', 'wrong', 'current']);
    expect(progressLabel()).toBe('2 / 7');
    expect(figure('Errors')).toBe('1');
    await backspace();
    expect(characterClasses().slice(0, 2)).toEqual(['correct', 'current']);
    await typeText('a');
    expect(characterClasses().slice(0, 3)).toEqual(['correct', 'correct', 'current']);
    expect(figure('Errors')).toBe('1');
    // 2 of 3 keystrokes: rounded down, never up to a share that was not reached.
    expect(figure('Accuracy')).toBe('66.6%');
    expect(host().querySelector('.typing-keyboard__key--next')?.getAttribute('data-key')).toBe(
      'KeyT',
    );
  });

  it('shows the Shift hint for capitals', async () => {
    window.sessionStorage.setItem(CUSTOM_TYPING_STORAGE_KEY, 'Paris');
    await open({ source: 'custom', mode: 'normal' });
    expect(host().querySelector('.typing-keyboard__key--next')?.getAttribute('data-key')).toBe(
      'KeyP',
    );
    expect(host().querySelector('.typing-keyboard__key--shift')?.getAttribute('data-key')).toBe(
      'ShiftLeft',
    );
  });

  it('times the run from the first key and stores the result exactly once', async () => {
    await open(ERRORS);
    await typeText('c');
    at(6_000);
    await typeText('at dog');
    expect(host().querySelector('.typing-result__title')?.textContent).toBe('Run complete');
    expect(figure('WPM')).toBe('14');
    expect(figure('Accuracy')).toBe('100%');
    expect(figure('Time')).toBe('0:06');
    expect(figure('Characters')).toBe('7');
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith({
      kind: 'typing',
      mode: 'normal',
      title: 'Mistake words',
      localDate: '2026-11-28',
      activeMs: 6_000,
      isCompleted: true,
      totalItems: 2,
      completedItems: 2,
      meta: { wpm: 14, accuracy: 1, characters: 7, errors: 0, source: { type: 'errors' } },
    });
    expect(host().textContent).toContain('16 WPM to go to the IELTS goal of 30 WPM.');
    expect(host().textContent).toContain('Result saved to your history.');

    // A layout switch re-creates the view on the same URL: the run (and its save) is kept.
    const before = host().querySelector('.typing-result');
    generation.value += 1;
    await flushPromises();
    expect(host().querySelector('.typing-result')).not.toBe(before);
    expect(host().querySelector('.typing-result')).not.toBeNull();
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
    expect(PracticeApi.listErrorWords).toHaveBeenCalledTimes(1);
  });

  it('pauses the clock while an input method composes and drops its text', async () => {
    await open(ERRORS);
    await typeText('c');
    await keydown('Process');
    expect(host().querySelector('.typing-stage__ime')?.textContent).toContain(
      'An input method is composing text.',
    );
    const input = captureInput();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.value = ' 猫';
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText' }));
    input.dispatchEvent(new CompositionEvent('compositionend', { data: '猫' }));
    await flushPromises();
    expect(progressLabel()).toBe('1 / 7');
    at(30_000);
    await typeText('a');
    expect(host().querySelector('.typing-stage__ime')).toBeNull();
    expect(progressLabel()).toBe('2 / 7');
    at(32_000);
    await typeText('t dog');
    expect(figure('Time')).toBe('0:02');
    expect(figure('WPM')).toBe('42');
  });

  it('pauses and resumes with Escape; paused time and keys do not count', async () => {
    await open(ERRORS);
    await typeText('ca');
    await keydown('Escape');
    expect(host().querySelector('.typing-overlay__title')?.textContent).toBe('Paused');
    at(60_000);
    await typeText('t');
    expect(progressLabel()).toBe('2 / 7');
    await keydown('Escape', document.activeElement);
    expect(host().querySelector('.typing-overlay')).toBeNull();
    at(63_000);
    await typeText('t dog');
    expect(figure('Time')).toBe('0:03');
  });

  it('pauses from the bar button and finishes early from the pause card', async () => {
    await open(ERRORS);
    await typeText('ca');
    button('Pause').click();
    await flushPromises();
    expect(host().querySelector('.typing-overlay__title')?.textContent).toBe('Paused');
    button('Finish').click();
    await flushPromises();
    expect(host().querySelector('.typing-result')).not.toBeNull();
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({ totalItems: 2, completedItems: 0 }),
    );
  });

  it('does not store a run without a single keystroke', async () => {
    await open(ERRORS);
    button('Finish').click();
    await flushPromises();
    expect(host().textContent).toContain('Nothing was typed, so this run was not saved.');
    expect(PracticeApi.startActivitySession).not.toHaveBeenCalled();
  });

  it('retries a failed save on request', async () => {
    vi.mocked(PracticeApi.startActivitySession).mockRejectedValueOnce(
      new ApiError('boom', 500, 'internal_error'),
    );
    await open(ERRORS);
    await typeText('cat dog');
    const alert = host().querySelector('.typing-result__save[role="alert"]');
    expect(alert).not.toBeNull();
    alert?.querySelector('button')?.click();
    await flushPromises();
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(2);
    expect(host().textContent).toContain('Result saved to your history.');
  });

  it('starts a fresh run with a new sample on "again"', async () => {
    await open(ERRORS);
    await typeText('cat dog');
    vi.mocked(PracticeApi.listErrorWords).mockResolvedValue(errorPage(['sun']));
    button('Again').click();
    await flushPromises();
    expect(PracticeApi.listErrorWords).toHaveBeenCalledTimes(2);
    expect(host().querySelector('.typing-text')?.textContent).toBe('sun');
    expect(progressLabel()).toBe('0 / 3');
  });

  it('releases the run and leaves on exit', async () => {
    await open(ERRORS);
    const router = mounted?.router;
    if (!router) throw new Error('not mounted');
    const replace = vi.spyOn(router, 'replace');
    host().querySelector<HTMLButtonElement>('.practice-session-shell__exit')?.click();
    await flushPromises();
    expect(hasRun(typingRunKey({ source: 'errors', mode: 'normal' }))).toBe(false);
    expect(replace).toHaveBeenCalledWith('/practice/typing');
  });
});

describe('typing session: the capture input', () => {
  it('erases back to the start of the word with Ctrl+Backspace', async () => {
    await open(ERRORS);
    await typeText('cat d');
    const erase = new InputEvent('beforeinput', {
      inputType: 'deleteWordBackward',
      cancelable: true,
    });
    captureInput().dispatchEvent(erase);
    await flushPromises();
    expect(erase.defaultPrevented).toBe(true);
    expect(progressLabel()).toBe('4 / 7');
  });

  it('blocks pasting', async () => {
    await open(ERRORS);
    const paste = new InputEvent('beforeinput', {
      inputType: 'insertFromPaste',
      data: 'cat dog',
      cancelable: true,
    });
    captureInput().dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
  });

  it('reads a mobile keyboard composing an English word live', async () => {
    await open(ERRORS);
    const input = captureInput();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    for (const word of ['c', 'ca', 'cat']) {
      input.value = ` ${word}`;
      input.dispatchEvent(
        new InputEvent('input', { inputType: 'insertCompositionText', data: word }),
      );
    }
    await flushPromises();
    expect(progressLabel()).toBe('3 / 7');
    input.dispatchEvent(new CompositionEvent('compositionend', { data: 'cat' }));
    await flushPromises();
    expect(input.value).toBe(' ');
    expect(progressLabel()).toBe('3 / 7');
    expect(host().querySelector('.typing-stage__ime')).toBeNull();
  });

  it('types only the key when a selection replaced the field', async () => {
    await open(ERRORS);
    const input = captureInput();
    input.value = 'c';
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: 'c' }));
    await flushPromises();
    expect(progressLabel()).toBe('1 / 7');
    expect(figure('Errors')).toBe('0');
    expect(input.value).toBe(' ');
  });
});

describe('typing session: loading the text', () => {
  it('shows loading, then an error with a retry, then the text', async () => {
    let fail: (reason: unknown) => void = () => undefined;
    vi.mocked(PracticeApi.listErrorWords)
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
      )
      .mockResolvedValueOnce(errorPage(['owl']));
    await open(ERRORS);
    expect(host().textContent).toContain('Loading…');
    fail(new ApiError('down', 0, 'network'));
    await flushPromises();
    const alert = host().querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    alert?.querySelector('button')?.click();
    await flushPromises();
    expect(host().querySelector('.typing-text')?.textContent).toBe('owl');
  });

  it('explains an empty mistake book instead of showing an empty board', async () => {
    vi.mocked(PracticeApi.listErrorWords).mockResolvedValue(errorPage([]));
    await open(ERRORS);
    expect(host().textContent).toContain('Your mistake book has no words yet.');
    expect(host().querySelector('.typing-capture')).toBeNull();
  });

  it('explains an incomplete link without asking the server', async () => {
    await open({ source: 'chapter', mode: 'normal', book: '7' });
    expect(host().textContent).toContain('This typing link is incomplete.');
    expect(PracticeApi.getChapterWords).not.toHaveBeenCalled();
  });

  it('types the words of a chapter and names the run after book and chapter', async () => {
    vi.mocked(PracticeApi.getChapterWords).mockResolvedValue({
      book: { id: 7, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
      chapter: { id: 70, position: 3 },
      words: [makePracticeWord({ headword: 'apple' }), makePracticeWord({ headword: 'river' })],
    });
    await open({ source: 'chapter', mode: 'normal', book: '7', chapter: '70' });
    expect(PracticeApi.getChapterWords).toHaveBeenCalledWith(7, 70);
    expect(host().querySelector('.practice-session-shell__title')?.textContent).toBe(
      'IELTS vocabulary · Chapter 3',
    );
    await typeText('apple river');
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'IELTS vocabulary · Chapter 3',
        // Without UI text: lists name the run in their own language.
        meta: expect.objectContaining({
          source: {
            type: 'chapter',
            bookId: 7,
            bookTitle: 'IELTS',
            builtinKey: 'ielts',
            chapterId: 70,
            chapterPosition: 3,
          },
        }),
      }),
    );
  });

  it('types the sentences of a listening material and links the run to it', async () => {
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({
      material: material(['I walk.', 'It’s “fine”.']),
    });
    await open({ source: 'material', mode: 'normal', material: '12' });
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledWith(12);
    expect(host().querySelector('.typing-text')?.textContent).toBe(`I walk. It's "fine".`);
    await typeText(`I walk. It's "fine".`);
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'A walk',
        materialId: 12,
        totalItems: 4,
        meta: expect.objectContaining({
          source: { type: 'material', materialId: 12, title: 'A walk' },
        }),
      }),
    );
  });

  it('says when a long material is cut to the run length', async () => {
    const sentence = 'The river runs quietly past the old market every single morning.';
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({
      material: material(Array.from({ length: 40 }, () => sentence)),
    });
    await open({ source: 'material', mode: 'normal', material: '12' });
    expect(host().textContent).toContain('This text is long, so this run uses its first 1500');
  });

  it('types the custom words kept in this tab, without their meanings', async () => {
    window.sessionStorage.setItem(CUSTOM_TYPING_STORAGE_KEY, 'apple 苹果\n\nriver\t河流');
    await open({ source: 'custom', mode: 'normal' });
    expect(host().querySelector('.typing-text')?.textContent).toBe('apple river');
  });

  it('explains missing custom words and leads back', async () => {
    await open({ source: 'custom', mode: 'normal' });
    expect(host().textContent).toContain('There are no custom words to type.');
    button('Back').click();
    await flushPromises();
    expect(mounted?.router.currentRoute.value.fullPath).toBe('/practice/typing');
  });

  it('offers the way back, not a useless retry, for a material that was deleted', async () => {
    vi.mocked(PracticeListeningApi.getMaterial).mockRejectedValue(
      new ApiError('gone', 404, 'material_not_found'),
    );
    await open({ source: 'material', mode: 'normal', material: '12' });
    expect(host().textContent).toContain('This listening material could not be found.');
    expect(host().textContent).not.toContain('Retry');
    button('Back').click();
    await flushPromises();
    expect(mounted?.router.currentRoute.value.fullPath).toBe('/practice/typing');
  });
});
