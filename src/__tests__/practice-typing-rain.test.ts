import { describe, expect, it } from 'vitest';
import { drawFromDeck } from 'src/services/practice/typing/word-rain-deck';
import {
  backspaceRain,
  createRain,
  endRain,
  releaseTarget,
  spawnedWords,
  tickRain,
  typeRain,
} from 'src/services/practice/typing/word-rain-engine';
import type {
  RainEvent,
  RainSettings,
  RainState,
  RainWord,
} from 'src/services/practice/typing/word-rain-types';
import {
  clampLanes,
  comboMultiplier,
  fallDurationMs,
  lanesForWidth,
  maxWordsOnScreen,
  RAIN_RULES,
  rainLevel,
  spawnIntervalMs,
  wordPoints,
} from 'src/services/practice/typing/word-rain-rules';

const SETTINGS: RainSettings = { lanes: 3, slowMotion: false, seed: 7 };
const POOL = ['apple', 'river', 'bright', 'travel', 'quiet', 'market'];
const FRAME_MS = 50;

/** Runs the game clock for `ms` in frames of 50 ms and collects the events. */
function advance(state: RainState, ms: number): { state: RainState; events: RainEvent[] } {
  let current = state;
  const events: RainEvent[] = [];
  for (let passed = 0; passed < ms; passed += FRAME_MS) {
    const update = tickRain(current, Math.min(FRAME_MS, ms - passed));
    current = update.state;
    events.push(...update.events);
  }
  return { state: current, events };
}

function typeWord(state: RainState, text: string): { state: RainState; events: RainEvent[] } {
  let current = state;
  const events: RainEvent[] = [];
  for (const character of text) {
    const update = typeRain(current, character);
    current = update.state;
    events.push(...update.events);
  }
  return { state: current, events };
}

const word = (id: number, text: string, progress: number, lane = 0): RainWord => ({
  id,
  text,
  lane,
  progress,
  typed: 0,
});

/** A running game with exactly these words on screen and no spawn due for a while. */
function withWords(words: RainWord[], overrides: Partial<RainState> = {}): RainState {
  return {
    ...createRain(POOL, SETTINGS),
    words,
    nextId: words.length + 1,
    untilSpawnMs: 60_000,
    ...overrides,
  };
}

describe('word rain rules', () => {
  it('falls faster and spawns more often on higher levels, never below the floors', () => {
    expect(fallDurationMs(1, false)).toBe(11_000);
    expect(fallDurationMs(2, false)).toBeCloseTo(9_900);
    expect(fallDurationMs(30, false)).toBe(RAIN_RULES.minFallMs);
    expect(spawnIntervalMs(1, false)).toBe(2_400);
    expect(spawnIntervalMs(2, false)).toBeCloseTo(2_112);
    expect(spawnIntervalMs(30, false)).toBe(RAIN_RULES.minSpawnMs);
    expect(maxWordsOnScreen(1, 3)).toBe(3);
    expect(maxWordsOnScreen(3, 3)).toBe(5);
    expect(maxWordsOnScreen(9, 3)).toBe(6);
  });

  it('slows everything down for reduced motion', () => {
    expect(fallDurationMs(1, true)).toBe(16_500);
    expect(spawnIntervalMs(1, true)).toBe(3_600);
  });

  it('levels up every 10 cleared words', () => {
    expect(rainLevel(0)).toBe(1);
    expect(rainLevel(9)).toBe(1);
    expect(rainLevel(10)).toBe(2);
    expect(rainLevel(25)).toBe(3);
  });

  it('raises the multiplier every five clean clears, up to ×5', () => {
    expect([0, 4, 5, 9, 10, 20, 40].map(comboMultiplier)).toEqual([1, 1, 2, 2, 3, 5, 5]);
    expect(wordPoints('apple', 0)).toBe(50);
    expect(wordPoints('apple', 5)).toBe(100);
  });

  it('picks lanes from the field width', () => {
    expect([360, 700, 1280].map(lanesForWidth)).toEqual([3, 4, 5]);
    expect([0, 3.6, 99, Number.NaN].map(clampLanes)).toEqual([2, 4, 8, 2]);
  });
});

describe('word rain engine', () => {
  it('drops the first word at once, then one per spawn interval', () => {
    const first = tickRain(createRain(POOL, SETTINGS), 0).state;
    expect(first.words).toHaveLength(1);
    expect(first.words[0]?.progress).toBe(0);
    expect(POOL).toContain(first.words[0]?.text);

    const waiting = advance(first, spawnIntervalMs(1, false) - FRAME_MS).state;
    expect(waiting.words).toHaveLength(1);
    const second = advance(waiting, FRAME_MS * 2).state;
    expect(second.words).toHaveLength(2);
    expect(spawnedWords(second)).toBe(2);
  });

  it('moves words down with the clock', () => {
    const state = advance(withWords([word(1, 'apple', 0)]), 5_500).state;
    expect(state.words[0]?.progress).toBeCloseTo(0.5);
    expect(state.elapsedMs).toBe(5_500);
  });

  it('keeps a long gap between frames from becoming one big jump', () => {
    const state = tickRain(withWords([word(1, 'apple', 0)]), 5_000).state;
    expect(state.elapsedMs).toBe(RAIN_RULES.maxStepMs);
  });

  it('costs a life and the combo when a word reaches the ground', () => {
    const start = withWords([word(1, 'apple', 0.99), word(2, 'river', 0.2, 1)], { combo: 4 });
    const { state, events } = advance(start, 200);
    expect(events).toEqual(['miss']);
    expect(state.lives).toBe(2);
    expect(state.combo).toBe(0);
    expect(state.missed).toBe(1);
    expect(state.words.map((entry) => entry.text)).toEqual(['river']);
  });

  it('ends the game when the last life is lost', () => {
    const start = withWords([word(1, 'apple', 0.999), word(2, 'river', 0.999, 1)], { lives: 2 });
    const { state, events } = advance(start, FRAME_MS);
    expect(events).toEqual(['miss', 'miss', 'over']);
    expect(state.over).toBe(true);
    expect(state.lives).toBe(0);
    expect(tickRain(state, FRAME_MS).state).toBe(state);
    expect(typeRain(state, 'r').state).toBe(state);
  });

  it('locks onto the lowest word with the typed first letter and clears it', () => {
    const start = withWords([
      word(1, 'river', 0.2),
      word(2, 'rain', 0.6, 1),
      word(3, 'apple', 0.9, 2),
    ]);
    const locked = typeRain(start, 'R');
    expect(locked.events).toEqual(['hit']);
    expect(locked.state.targetId).toBe(2);
    const { state, events } = typeWord(locked.state, 'ain');
    expect(events).toEqual(['hit', 'hit', 'clear']);
    expect(state.words.map((entry) => entry.id)).toEqual([1, 3]);
    expect(state.targetId).toBeNull();
    expect(state.cleared).toBe(1);
    expect(state.combo).toBe(1);
    expect(state.score).toBe(40);
    expect(state.correctCharacters).toBe(4);
  });

  it('counts a key that fits no word as an error and resets the combo', () => {
    const start = withWords([word(1, 'apple', 0.3)], { combo: 7 });
    const wrongFirst = typeRain(start, 'z');
    expect(wrongFirst.events).toEqual(['wrong']);
    expect(wrongFirst.state.errors).toBe(1);
    expect(wrongFirst.state.combo).toBe(0);
    const locked = typeRain(wrongFirst.state, 'a').state;
    const wrongNext = typeRain(locked, 'x');
    expect(wrongNext.events).toEqual(['wrong']);
    expect(wrongNext.state.targetId).toBe(1);
    expect(wrongNext.state.keystrokes).toBe(3);
  });

  it('ignores a space between words, but takes the space of a locked phrase', () => {
    const cleared = typeWord(
      withWords([word(1, 'apple', 0.3), word(2, 'take off', 0.2, 1)]),
      'apple',
    );
    const spaced = typeRain(cleared.state, ' ');
    // The habit of typing words apart: no keystroke, no error, the combo stays.
    expect(spaced.events).toEqual([]);
    expect(spaced.state).toBe(cleared.state);
    expect(spaced.state.combo).toBe(1);

    const phrase = typeWord(spaced.state, 'take');
    const inside = typeRain(phrase.state, ' ');
    expect(inside.events).toEqual(['hit']);
    const done = typeWord(inside.state, 'off');
    expect(done.events.at(-1)).toBe('clear');
    expect(done.state.errors).toBe(0);
    expect(done.state.combo).toBe(2);
  });

  it('takes letters back with Backspace and releases the word at zero', () => {
    const locked = typeWord(withWords([word(1, 'apple', 0.3)]), 'ap').state;
    const once = backspaceRain(locked).state;
    expect(once.words[0]?.typed).toBe(1);
    expect(once.targetId).toBe(1);
    const released = backspaceRain(once).state;
    expect(released.targetId).toBeNull();
    expect(backspaceRain(released).state).toBe(released);
    const cleared = releaseTarget(locked).state;
    expect(cleared.targetId).toBeNull();
    expect(cleared.words[0]?.typed).toBe(0);
  });

  it('levels up on the tenth clear: words fall faster and more may be on screen', () => {
    const start = withWords([word(1, 'go', 0.1)], { cleared: 9 });
    const { state, events } = typeWord(start, 'go');
    expect(events).toEqual(['hit', 'clear', 'levelUp']);
    expect(rainLevel(state.cleared)).toBe(2);
    const slow = advance(withWords([word(1, 'apple', 0)]), 1_000).state.words[0]?.progress ?? 0;
    const fast = advance({ ...state, words: [word(9, 'apple', 0)] }, 1_000).state.words[0];
    expect(fast?.progress ?? 0).toBeGreaterThan(slow);
  });

  it('raises the points of a clear with the combo', () => {
    const start = withWords([word(1, 'apple', 0.1)], { combo: 5, score: 100 });
    const { state } = typeWord(start, 'apple');
    expect(state.score).toBe(200);
    expect(state.combo).toBe(6);
  });

  it('never spawns into a lane whose newest word is still near the top', () => {
    const blocked = withWords(
      [word(1, 'apple', 0.05, 0), word(2, 'river', 0.05, 1), word(3, 'quiet', 0.05, 2)],
      { untilSpawnMs: 0, cleared: 30 },
    );
    const next = tickRain(blocked, 0).state;
    expect(next.words).toHaveLength(3);
    expect(next.untilSpawnMs).toBe(RAIN_RULES.spawnRetryMs);
  });

  it('slows the fall for reduced motion', () => {
    const normal = advance(withWords([word(1, 'apple', 0)]), 1_100).state.words[0]?.progress;
    const slowSettings = { ...SETTINGS, slowMotion: true };
    const slow = advance(withWords([word(1, 'apple', 0)], { settings: slowSettings }), 1_100).state
      .words[0]?.progress;
    expect(normal).toBeCloseTo(0.1);
    expect(slow).toBeCloseTo(0.1 / RAIN_RULES.slowMotionFactor);
  });

  it('plays the same game for the same seed', () => {
    const play = (): string[] =>
      advance(createRain(POOL, SETTINGS), 20_000).state.words.map(
        (entry) => `${entry.text}@${String(entry.lane)}`,
      );
    expect(play()).toEqual(play());
  });

  it('can be ended at any time', () => {
    const state = withWords([word(1, 'apple', 0.3)]);
    expect(endRain(state).over).toBe(true);
    expect(endRain(endRain(state))).toEqual(endRain(state));
  });
});

describe('word rain deck', () => {
  it('prefers a word whose first letter no falling word starts with', () => {
    const deck = { order: [0, 1, 2], cursor: 0, random: 1 };
    const drawn = drawFromDeck(['apple', 'avocado', 'river'], ['ant'], deck);
    expect(drawn.word).toBe('river');
    expect(drawn.deck.cursor).toBe(1);
    expect(drawn.deck.order).toEqual([2, 0, 1]);
  });

  it('reshuffles when the deck is used up and still draws when every letter is taken', () => {
    const deck = { order: [0, 1], cursor: 2, random: 5 };
    const drawn = drawFromDeck(['apple', 'avocado'], ['ant'], deck);
    expect(['apple', 'avocado']).toContain(drawn.word);
    expect(drawn.deck.cursor).toBe(1);
  });
});
