import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { SENTENCE_GAP_MS } from 'src/pages/practice-session/listening/listening-playback';
import ListeningSessionView from 'src/pages/practice-session/listening/ListeningSessionView.vue';
import { LearningApi } from 'src/services/learning-api';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import type { ListeningMaterialDetail } from 'src/models/practice-listening';
import { hasRun } from 'src/services/practice/shared/active-runs';
import { makeSession } from './practice-fixtures';
import {
  MATERIAL_ID,
  fakeHealthFetch,
  finishPlay,
  makeMaterialDetail,
  pressKey,
  releaseListeningRuns,
  resetSpeech,
  speech,
  wordCard,
} from './practice-listening-session-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/services/learning-api');
vi.mock('src/composables/practice/sessions/useSpeechPlayer', async () => ({
  useSpeechPlayer: (await import('./practice-listening-session-fixtures')).fakeUseSpeechPlayer,
}));
vi.mock('src/components/novel/WordCardPopover.vue', async () => ({
  default: (await import('./practice-listening-session-fixtures')).WordCardStub,
}));

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

async function open(): Promise<HTMLElement> {
  mounted = mountPractice(ListeningSessionView, {
    route: {
      path: '/practice/session/listening',
      query: { material: String(MATERIAL_ID), mode: 'playback' },
    },
  });
  await flushPromises();
  await flushPromises();
  return mounted.host;
}

const urls = (): string[] => speech.plays.map((play) => play.url);
const audio = (ordinal: number): string => `/audio/${100 + ordinal}?accent=en-GB`;

function currentSentence(host: HTMLElement): string {
  return (
    host.querySelector('.listening-row[aria-current="true"] .listening-row__english')
      ?.textContent ?? ''
  ).trim();
}

/** The transport button whose label is "Play" or "Pause". */
function playButton(host: HTMLElement): HTMLButtonElement | undefined {
  return Array.from(host.querySelectorAll<HTMLButtonElement>('.listening-key-button')).find(
    (button) => /^(Play|Pause)/.test(button.textContent?.trim() ?? ''),
  );
}

function buttonByText(host: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(host.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(label),
  );
  if (!button) throw new Error(`No button "${label}"`);
  return button;
}

async function endSentenceAndWait(): Promise<void> {
  finishPlay('ended');
  await flushPromises();
  await vi.advanceTimersByTimeAsync(SENTENCE_GAP_MS);
  await flushPromises();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  resetSpeech();
  speech.mode = 'manual';
  warn = vi.spyOn(console, 'warn');
  vi.spyOn(globalThis, 'fetch').mockImplementation(fakeHealthFetch());
  vi.mocked(PracticeListeningApi.sentenceAudioUrl).mockImplementation(
    (id, accent) => `/audio/${id}?accent=${accent}`,
  );
  vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({ material: makeMaterialDetail() });
  vi.mocked(PracticeApi.startActivitySession).mockResolvedValue({
    session: makeSession({ kind: 'listening', mode: 'playback' }),
  });
  vi.mocked(LearningApi.lookupDictionary).mockResolvedValue(null);
  wordCard.open.mockClear();
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  releaseListeningRuns();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('listening session: playback', () => {
  it('plays sentence after sentence, follows the current one and ends with the report', async () => {
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({
      material: makeMaterialDetail(2),
    });
    const host = await open();

    expect(urls()).toEqual([audio(1)]);
    expect(currentSentence(host)).toBe('Jiang Chen opened the door.');
    expect(playButton(host)?.textContent).toContain('Pause');

    finishPlay('ended');
    await flushPromises();
    expect(urls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(SENTENCE_GAP_MS);
    await flushPromises();

    expect(urls()).toEqual([audio(1), audio(2)]);
    expect(currentSentence(host)).toBe('The wind was cold outside.');

    finishPlay('ended');
    await flushPromises();

    expect(host.textContent).toContain('You reached the end of this session.');
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'listening',
        mode: 'playback',
        materialId: MATERIAL_ID,
        totalItems: 2,
        completedItems: 2,
        isCompleted: true,
      }),
    );
    const intlify = warn.mock.calls.flat().map(String);
    expect(intlify.filter((line) => line.includes('[intlify]'))).toEqual([]);
  });

  it('pauses and resumes with Alt, plays from a clicked sentence and repeats one sentence', async () => {
    const host = await open();

    pressKey('Alt');
    await flushPromises();
    expect(speech.stop).toHaveBeenCalled();
    expect(playButton(host)?.textContent).toContain('Play');

    pressKey('Alt');
    await flushPromises();
    expect(urls()).toEqual([audio(1), audio(1)]);

    host.querySelectorAll<HTMLButtonElement>('.listening-row__jump')[2]?.click();
    await flushPromises();
    expect(urls().at(-1)).toBe(audio(3));
    expect(currentSentence(host)).toBe('He looked at the empty street.');

    const repeat = buttonByText(host, 'Repeat sentence');
    repeat.click();
    await flushPromises();
    expect(repeat.getAttribute('aria-pressed')).toBe('true');

    await endSentenceAndWait();
    expect(urls().slice(-2)).toEqual([audio(3), audio(3)]);
  });

  it('moves with the arrow keys and keeps playing', async () => {
    const host = await open();

    pressKey('ArrowDown');
    await flushPromises();
    expect(urls().at(-1)).toBe(audio(2));
    pressKey('ArrowUp');
    await flushPromises();
    expect(urls().at(-1)).toBe(audio(1));
    expect(currentSentence(host)).toBe('Jiang Chen opened the door.');
  });

  it('waits for a tap when autoplay is refused', async () => {
    speech.mode = 'blocked';
    const host = await open();

    const overlay = host.querySelector<HTMLButtonElement>('.listening-audio-notice__overlay');
    expect(overlay?.textContent).toContain('Click or tap to enable sound');
    expect(playButton(host)?.textContent).toContain('Play');

    speech.mode = 'manual';
    overlay?.click();
    await flushPromises();

    expect(urls()).toEqual([audio(1), audio(1)]);
    expect(host.querySelector('.listening-audio-notice__overlay')).toBeNull();
    expect(playButton(host)?.textContent).toContain('Pause');
  });

  it('hides the English text and shows the source after each paragraph', async () => {
    const host = await open();
    expect(host.querySelectorAll('.practice-lookup-text__word').length).toBeGreaterThan(0);

    buttonByText(host, 'Hide English').click();
    await flushPromises();
    expect(host.querySelectorAll('.practice-lookup-text__word')).toHaveLength(0);
    expect(host.querySelector('.listening-row__english--hidden')?.textContent?.trim()).toBe(
      '••• ••• ••• ••• •••',
    );

    buttonByText(host, 'Show source text').click();
    await flushPromises();
    const sources = Array.from(host.querySelectorAll('.listening-row__source'));
    expect(sources.map((source) => source.textContent)).toEqual(['第 1 段原文。', '第 2 段原文。']);
  });

  it('keeps the bar in view: only the content scrolls, not the page with the bar', async () => {
    const host = await open();

    const shell = host.querySelector('.practice-session-shell');
    expect(shell?.classList.contains('practice-session-shell--pinned-bar')).toBe(true);
    // The mode stays readable beside a long material title that a phone cuts short.
    expect(host.querySelector('.practice-session-shell__title-main')?.textContent).toBe(
      'Chapter One',
    );
    expect(host.querySelector('.practice-session-shell__title-detail')?.textContent).toBe(
      ' · Audio playback',
    );
  });

  it('stops for good when the run is left in the pause between two sentences', async () => {
    const host = await open();
    finishPlay('ended');
    await flushPromises();
    // Inside the 600 ms gap: leave with ✕.
    host.querySelector<HTMLButtonElement>('.practice-session-shell__exit')?.click();
    await flushPromises();
    expect(hasRun(`listening:${MATERIAL_ID}:playback`)).toBe(false);

    await vi.advanceTimersByTimeAsync(SENTENCE_GAP_MS * 3);
    await flushPromises();

    expect(urls()).toEqual([audio(1)]);
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
  });

  it('never starts playing a run that was left while its material loaded', async () => {
    let resolve: (value: { material: ListeningMaterialDetail }) => void = () => undefined;
    vi.mocked(PracticeListeningApi.getMaterial).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const host = await open();
    host.querySelector<HTMLButtonElement>('.practice-session-shell__exit')?.click();
    await flushPromises();

    resolve({ material: makeMaterialDetail() });
    await flushPromises();
    await vi.advanceTimersByTimeAsync(SENTENCE_GAP_MS * 3);

    expect(urls()).toEqual([]);
    expect(PracticeApi.startActivitySession).not.toHaveBeenCalled();
  });

  it('pauses when a word is looked up', async () => {
    const host = await open();

    host.querySelector<HTMLButtonElement>('.practice-lookup-text__word')?.click();
    await flushPromises();

    expect(wordCard.open).toHaveBeenCalledTimes(1);
    expect(LearningApi.lookupDictionary).toHaveBeenCalledWith('Jiang');
    expect(playButton(host)?.textContent).toContain('Play');
  });
});
