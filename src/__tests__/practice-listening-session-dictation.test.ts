import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import ListeningSessionView from 'src/pages/practice-session/listening/ListeningSessionView.vue';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeSession } from './practice-fixtures';
import {
  MATERIAL_ID,
  fakeHealthFetch,
  makeDictationResult,
  makeListeningSentence,
  makeMaterialDetail,
  makeSentenceError,
  releaseListeningRuns,
  resetSpeech,
  speech,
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

const TYPED = 'jiang chen opend the now';
let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

async function open(query: Record<string, string>): Promise<HTMLElement> {
  mounted = mountPractice(ListeningSessionView, {
    route: { path: '/practice/session/listening', query },
  });
  await flushPromises();
  await flushPromises();
  return mounted.host;
}

const openMaterial = (): Promise<HTMLElement> =>
  open({ material: String(MATERIAL_ID), mode: 'dictation' });

const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

function answerBox(host: HTMLElement): HTMLTextAreaElement {
  const box = host.querySelector('textarea');
  if (!box) throw new Error('No answer box');
  return box;
}

function type(host: HTMLElement, value: string): void {
  const box = answerBox(host);
  box.value = value;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

function keyInBox(host: HTMLElement, key: string, init: KeyboardEventInit = {}): void {
  answerBox(host).dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...init }),
  );
}

function buttonByText(host: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(host.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(label),
  );
  if (!button) throw new Error(`No button "${label}"`);
  return button;
}

const tokenClasses = (host: HTMLElement): string[] =>
  Array.from(host.querySelectorAll('.listening-diff__tokens .listening-diff__token')).map((token) =>
    token.className.replace('listening-diff__token ', ''),
  );

beforeEach(() => {
  resetSpeech();
  warn = vi.spyOn(console, 'warn');
  vi.spyOn(globalThis, 'fetch').mockImplementation(fakeHealthFetch());
  vi.mocked(PracticeListeningApi.sentenceAudioUrl).mockImplementation(
    (id, accent) => `/audio/${id}?accent=${accent}`,
  );
  vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({ material: makeMaterialDetail() });
  vi.mocked(PracticeListeningApi.dictateSentence).mockImplementation((id, input) =>
    Promise.resolve(makeDictationResult(makeListeningSentence(id - 100), input.accept ? 1 : 1 / 3)),
  );
  vi.mocked(PracticeApi.startActivitySession).mockResolvedValue({
    session: makeSession({ kind: 'listening', mode: 'dictation' }),
  });
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  releaseListeningRuns();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('listening session: sentence dictation', () => {
  it('offers the names, submits with Enter and shows the word diff', async () => {
    const host = await openMaterial();

    expect(text(host)).toContain('Sentence 1');
    expect(text(host)).toContain('Sentence dictation');
    const chips = Array.from(host.querySelectorAll('.listening-names__chip'));
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(['Jiang', 'Chen']);
    const box = answerBox(host);
    expect(box.getAttribute('lang')).toBe('en');
    expect(box.getAttribute('autocomplete')).toBe('off');
    expect(box.getAttribute('spellcheck')).toBe('false');
    expect(box.hasAttribute('name')).toBe(false);
    expect(box.closest('form')).toBeNull();

    type(host, TYPED);
    keyInBox(host, 'Enter');
    await flushPromises();

    expect(PracticeListeningApi.dictateSentence).toHaveBeenCalledWith(101, {
      input: TYPED,
      localDate: toLocalDate(),
    });
    expect(tokenClasses(host)).toEqual([
      'listening-diff__token--given',
      'listening-diff__token--given',
      'listening-diff__token--wrong',
      'listening-diff__token--match',
      'listening-diff__token--missing',
      'listening-diff__token--extra',
    ]);
    const wrong = host.querySelector('.listening-diff__token--wrong');
    expect(wrong?.querySelector('.listening-diff__text')?.textContent).toBe('opend');
    expect(wrong?.querySelector('.listening-diff__expected')?.textContent?.trim()).toBe('opened');
    expect(wrong?.textContent).toContain('should be: opened');
    expect(host.querySelector('.listening-diff__accuracy strong')?.textContent).toBe('33%');
    expect(text(host)).toContain('1 of 3 words right');
    expect(host.querySelectorAll('.listening-names__chip')).toHaveLength(0);
    expect(answerBox(host).readOnly).toBe(true);
    const words = Array.from(host.querySelectorAll('.practice-lookup-text__word'));
    expect(words.map((word) => word.textContent?.trim())).toEqual([
      'Jiang',
      'Chen',
      'opened',
      'the',
      'door',
    ]);
    expect(
      warn.mock.calls
        .flat()
        .map(String)
        .filter((line) => line.includes('[intlify]')),
    ).toEqual([]);
  });

  it('counts an imperfect answer as right on request', async () => {
    const host = await openMaterial();
    type(host, TYPED);
    keyInBox(host, 'Enter');
    await flushPromises();

    buttonByText(host, 'Count it as right').click();
    await flushPromises();

    expect(PracticeListeningApi.dictateSentence).toHaveBeenLastCalledWith(101, {
      input: TYPED,
      localDate: toLocalDate(),
      accept: true,
    });
    expect(text(host)).toContain('Counted as right');
    expect(text(host)).not.toContain('Count it as right');
  });

  it('keeps Shift+Enter for new lines and leaves Enter to an input method while it composes', async () => {
    const host = await openMaterial();
    type(host, 'jiang');

    keyInBox(host, 'Enter', { shiftKey: true });
    answerBox(host).dispatchEvent(new Event('compositionstart'));
    await flushPromises();
    expect(text(host)).toContain('Your input method is still composing.');
    keyInBox(host, 'Enter', { isComposing: true });
    await flushPromises();
    expect(PracticeListeningApi.dictateSentence).not.toHaveBeenCalled();

    answerBox(host).dispatchEvent(new Event('compositionend'));
    await flushPromises();
    expect(text(host)).not.toContain('Your input method is still composing.');
    keyInBox(host, 'Enter');
    await flushPromises();
    expect(PracticeListeningApi.dictateSentence).toHaveBeenCalledTimes(1);
  });

  it('submits and moves on with ↓, goes back with ↑ and replays with Tab inside the box', async () => {
    const host = await openMaterial();
    type(host, TYPED);

    keyInBox(host, 'ArrowDown');
    await flushPromises();
    expect(PracticeListeningApi.dictateSentence).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.listening-diff')).not.toBeNull();

    keyInBox(host, 'ArrowDown');
    await flushPromises();
    expect(text(host)).toContain('Sentence 2');
    expect(answerBox(host).value).toBe('');
    expect(speech.plays.at(-1)?.url).toBe('/audio/102?accent=en-GB');

    keyInBox(host, 'Tab');
    expect(speech.plays.at(-1)?.url).toBe('/audio/102?accent=en-GB');
    expect(speech.plays).toHaveLength(3);

    keyInBox(host, 'ArrowUp');
    await flushPromises();
    expect(text(host)).toContain('Sentence 1');
  });

  it('leaves ↑ / ↓ to the caret while a typed answer needs them', async () => {
    const host = await open({ material: String(MATERIAL_ID), mode: 'dictation', from: '2' });
    const box = answerBox(host);
    const press = (key: string): boolean =>
      box.dispatchEvent(
        new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }),
      );
    const typed = ['the wind was', 'cold'].join('\n');
    type(host, typed);

    // ↑ never leaves the sentence and throws the typed answer away.
    box.setSelectionRange(14, 14);
    expect(press('ArrowUp')).toBe(true);
    await flushPromises();
    expect(text(host)).toContain('Sentence 2');
    expect(box.value).toBe(typed);

    // ↓ in the middle of the text moves the caret; at the very end it submits.
    box.setSelectionRange(3, 3);
    expect(press('ArrowDown')).toBe(true);
    await flushPromises();
    expect(PracticeListeningApi.dictateSentence).not.toHaveBeenCalled();
    box.setSelectionRange(box.value.length, box.value.length);
    expect(press('ArrowDown')).toBe(false);
    await flushPromises();
    expect(PracticeListeningApi.dictateSentence).toHaveBeenCalledTimes(1);

    // Revealed, the arrows move between sentences again.
    press('ArrowUp');
    await flushPromises();
    expect(text(host)).toContain('Sentence 1');
  });

  it('lets the learner try a sentence again', async () => {
    const host = await openMaterial();
    type(host, TYPED);
    keyInBox(host, 'Enter');
    await flushPromises();

    buttonByText(host, 'Try again').click();
    await flushPromises();

    expect(host.querySelector('.listening-diff')).toBeNull();
    expect(answerBox(host).value).toBe('');
    expect(answerBox(host).readOnly).toBe(false);
    expect(speech.plays).toHaveLength(2);
  });

  it('practises the sentence mistake book with the names of each material', async () => {
    vi.mocked(PracticeListeningApi.listSentenceErrors).mockResolvedValue({
      items: [makeSentenceError(1, 7, 'Material A'), makeSentenceError(2, 8, 'Material B')],
      total: 2,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({
      material: makeMaterialDetail(4, { id: 7, title: 'Material A' }),
    });
    const host = await open({ scope: 'errors', mode: 'dictation' });

    expect(PracticeListeningApi.listSentenceErrors).toHaveBeenCalledWith({
      page: 1,
      pageSize: 200,
    });
    expect(text(host)).toContain('Sentence mistakes · Sentence dictation');
    expect(text(host)).toContain('From “Material A”');
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledWith(7);
    expect(speech.plays[0]?.url).toBe('/audio/7001?accent=en-GB');
    const chips = Array.from(host.querySelectorAll('.listening-names__chip'));
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(['Jiang', 'Chen']);
    expect(host.querySelector('[aria-label="Mode"]')).toBeNull();
  });

  it('says so when the sentence mistake book is empty', async () => {
    vi.mocked(PracticeListeningApi.listSentenceErrors).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 200,
    });
    const host = await open({ scope: 'errors', mode: 'dictation' });
    expect(text(host)).toContain('There are no sentence mistakes.');
  });

  it('keeps the sentence and the typed text when the view is created again', async () => {
    let host = await openMaterial();
    type(host, 'jiang chen');
    mounted?.unmount();

    host = await openMaterial();

    expect(answerBox(host).value).toBe('jiang chen');
    expect(text(host)).toContain('Sentence 1');
    expect(PracticeListeningApi.getMaterial).toHaveBeenCalledTimes(1);
  });

  it('stores the run with its dictation accuracy when it ends', async () => {
    vi.mocked(PracticeListeningApi.getMaterial).mockResolvedValue({
      material: makeMaterialDetail(1),
    });
    const host = await openMaterial();
    type(host, TYPED);
    keyInBox(host, 'Enter');
    await flushPromises();
    keyInBox(host, 'Enter');
    await flushPromises();

    expect(host.querySelector('.listening-report__tile--accuracy dd')?.textContent).toBe('33%');
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'dictation',
        totalItems: 1,
        completedItems: 1,
        isCompleted: true,
        meta: expect.objectContaining({ dictated: 1, averageAccuracy: 1 / 3 }) as unknown,
      }),
    );
  });
});
