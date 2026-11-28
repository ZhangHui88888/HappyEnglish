import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TypingSessionView from 'src/pages/practice-session/typing/TypingSessionView.vue';
import { PracticeApi } from 'src/services/practice-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';
import { CUSTOM_TYPING_STORAGE_KEY } from 'src/services/practice/typing/custom-words';
import { makeSession } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const GAME = { source: 'custom', mode: 'game' };
const RUN_KEY = 'typing:custom:game:::';
const START = new Date(2026, 10, 28, 9, 0, 0).getTime();
/** The longest step the game simulates per frame. */
const FRAME_MS = 250;

let mounted: MountedPractice | undefined;
let frames: FrameRequestCallback[] = [];
let frameTime = 0;
let spies: Array<{ mockRestore: () => void }> = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  frames = [];
  frameTime = 0;
  spies = [
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    }),
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      frames = [];
    }),
    vi.spyOn(console, 'warn'),
  ];
  window.sessionStorage.setItem(CUSTOM_TYPING_STORAGE_KEY, 'cat\ndog\nemu\nfox\nowl\nyak');
  vi.mocked(PracticeApi.startActivitySession).mockReset();
  vi.mocked(PracticeApi.startActivitySession).mockResolvedValue({
    session: makeSession({ kind: 'typing' }),
  });
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  releaseRun(RUN_KEY);
  spies.forEach((spy) => spy.mockRestore());
  window.sessionStorage.clear();
  vi.useRealTimers();
});

async function openGame(): Promise<void> {
  mounted = mountPractice(TypingSessionView, {
    route: { path: '/practice/session/typing', query: GAME },
  });
  await flushPromises();
}

const host = (): HTMLElement => {
  if (!mounted) throw new Error('not mounted');
  return mounted.host;
};

/** Runs `count` animation frames `stepMs` apart. */
async function playFrames(count: number, stepMs = FRAME_MS): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    const callbacks = frames.splice(0);
    frameTime += stepMs;
    callbacks.forEach((callback) => callback(frameTime));
  }
  await flushPromises();
}

async function typeText(text: string): Promise<void> {
  const input = host().querySelector<HTMLInputElement>('.typing-capture');
  if (!input) throw new Error('no capture input');
  for (const character of text) {
    input.value = ` ${character}`;
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: character }));
  }
  await flushPromises();
}

const fallingWords = (): string[] =>
  [...host().querySelectorAll('.rain-field__word')].map(
    (element) => element.textContent?.replace(/\s+/g, '') ?? '',
  );

function figure(label: string): string | undefined {
  const tile = [...host().querySelectorAll('.typing-stat')].find(
    (element) => element.querySelector('.typing-stat__label')?.textContent?.trim() === label,
  );
  return tile?.querySelector('.typing-stat__value')?.textContent?.trim();
}

const livesLabel = (): string | null | undefined =>
  host().querySelector('.rain-hud__hearts')?.getAttribute('aria-label');

function button(label: string): HTMLButtonElement {
  const found = [...host().querySelectorAll<HTMLButtonElement>('button')].find(
    (element) =>
      element.getAttribute('aria-label') === label || element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
}

async function startGame(): Promise<void> {
  await openGame();
  button('Start').click();
  await flushPromises();
  await playFrames(1);
}

/** Lets the rain fall until the game is over (at most two simulated minutes). */
async function playUntilOver(): Promise<void> {
  for (let round = 0; round < 480 && !host().querySelector('.typing-result'); round += 1) {
    await playFrames(1);
  }
}

describe('typing session: word rain', () => {
  it('shows the rules and lets nothing fall before Start', async () => {
    await openGame();
    expect(host().querySelector('.typing-overlay__title')?.textContent).toBe('Word rain');
    expect(host().textContent).toContain('one of your 3 lives. Every 10 cleared words');
    expect(document.activeElement?.textContent?.trim()).toBe('Start');
    expect(frames).toHaveLength(0);
    expect(figure('Score')).toBe('0');
    expect(figure('Level')).toBe('1');
    expect(livesLabel()).toBe('3 lives left');
    const warnings = vi.mocked(console.warn).mock.calls.flat().map(String);
    expect(warnings.filter((entry) => entry.includes('[intlify]'))).toEqual([]);
  });

  it('drops a word after Start and clears it when its letters are typed', async () => {
    await startGame();
    expect(host().querySelector('.typing-overlay')).toBeNull();
    const [first] = fallingWords();
    expect(['cat', 'dog', 'emu', 'fox', 'owl', 'yak']).toContain(first);
    await typeText(first ?? '');
    expect(fallingWords()).not.toContain(first);
    expect(figure('Score')).toBe('30');
    expect(figure('Combo')).toBe('×1');
    expect(host().querySelector('.practice-session-shell__progress-label')?.textContent).toContain(
      'Level 1',
    );
  });

  it('marks the typed letters of the locked word', async () => {
    await startGame();
    const [first] = fallingWords();
    await typeText(first?.charAt(0) ?? '');
    const target = host().querySelector('.rain-field__word--target');
    expect(target?.querySelector('.rain-field__typed')?.textContent).toBe(first?.charAt(0));
  });

  it('takes a life for every word that lands and ends after the third, storing the run once', async () => {
    await startGame();
    const [first] = fallingWords();
    await typeText(first ?? '');
    await typeText('q');
    let lostOne = false;
    for (let round = 0; round < 200 && !lostOne; round += 1) {
      await playFrames(1);
      lostOne = livesLabel() === '2 lives left';
    }
    expect(lostOne).toBe(true);
    expect(host().querySelector('.rain-field--shake')).not.toBeNull();
    await playUntilOver();
    expect(host().querySelector('.typing-result__title')?.textContent).toBe('Game over');
    expect(figure('Score')).toBe('30');
    expect(figure('Level')).toBe('1');
    expect(PracticeApi.startActivitySession).toHaveBeenCalledTimes(1);
    const input = vi.mocked(PracticeApi.startActivitySession).mock.calls[0]?.[0];
    expect(input).toMatchObject({
      kind: 'typing',
      mode: 'game',
      title: 'Custom words',
      isCompleted: true,
      completedItems: 1,
      meta: { characters: 3, errors: 1, score: 30, level: 1, accuracy: 0.75 },
    });
    expect(input?.totalItems).toBeGreaterThanOrEqual(4);
    expect(frames).toHaveLength(0);
  });

  it('freezes the rain while paused with Escape and goes on after Escape', async () => {
    await startGame();
    await playFrames(8);
    const before = host().querySelector<HTMLElement>('.rain-field__word')?.style.top;
    const input = host().querySelector('.typing-capture');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(host().querySelector('.typing-overlay__title')?.textContent).toBe('Paused');
    await playFrames(8);
    expect(host().querySelector<HTMLElement>('.rain-field__word')?.style.top).toBe(before);
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await flushPromises();
    expect(host().querySelector('.typing-overlay')).toBeNull();
    await playFrames(2);
    expect(host().querySelector<HTMLElement>('.rain-field__word')?.style.top).not.toBe(before);
  });

  it('pauses when the page is hidden', async () => {
    await startGame();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    visibility.mockRestore();
    expect(host().querySelector('.typing-overlay__title')?.textContent).toBe('Paused');
    expect(frames).toHaveLength(0);
  });

  it('lets words fall more slowly with reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    await startGame();
    await playFrames(4);
    vi.unstubAllGlobals();
    const top = host().querySelector<HTMLElement>('.rain-field__word')?.style.top ?? '';
    const progress = Number(/calc\(([\d.]+) \*/.exec(top)?.[1]);
    expect(progress).toBeCloseTo(1_000 / 16_500, 3);
  });

  it('ends the game early from the bar and stores what was played', async () => {
    await startGame();
    const [first] = fallingWords();
    await typeText(first ?? '');
    button('Finish').click();
    await flushPromises();
    // Stopped with lives left: not the "Game over" of three lost lives.
    expect(host().querySelector('.typing-result__title')?.textContent).toBe('Game ended early');
    expect(PracticeApi.startActivitySession).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'game', completedItems: 1 }),
    );
  });
});
