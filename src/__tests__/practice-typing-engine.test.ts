import { describe, expect, it } from 'vitest';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import {
  characterStatus,
  correctCharacters,
  createTypingState,
  deleteBackward,
  deleteWordBackward,
  finishTyping,
  nextCharacter,
  typeCharacters,
  typingProgress,
  typingStats,
  wordCounts,
} from 'src/services/practice/typing/typing-engine';
import {
  activitySessionInput,
  isWorthSaving,
  normalResult,
  rainResult,
  readTypingMeta,
} from 'src/services/practice/typing/typing-result';
import {
  accuracyPercent,
  accuracyRatio,
  clockElapsed,
  formatAccuracy,
  formatClock,
  IDLE_CLOCK,
  setClockRunning,
  wordsPerMinute,
} from 'src/services/practice/typing/typing-stats';
import { createRain, typeRain } from 'src/services/practice/typing/word-rain-engine';

describe('typing maths', () => {
  it('counts five correct characters as one word per minute', () => {
    expect(wordsPerMinute(150, 60_000)).toBe(30);
    expect(wordsPerMinute(250, 30_000)).toBe(100);
    expect(wordsPerMinute(37, 60_000)).toBe(7);
    expect(wordsPerMinute(0, 60_000)).toBe(0);
  });

  it('measures speed over at least one second', () => {
    expect(wordsPerMinute(5, 0)).toBe(60);
    expect(wordsPerMinute(5, 400)).toBe(60);
  });

  it('accuracy is the share of keystrokes that were right', () => {
    expect(accuracyRatio(0, 0)).toBe(1);
    expect(accuracyRatio(50, 5)).toBe(0.9);
    expect(accuracyRatio(4, 9)).toBe(0);
  });

  it('shows accuracy rounded down to a tenth, so a mistake never reads 100 %', () => {
    expect(accuracyPercent(accuracyRatio(420, 1))).toBe(99.7);
    expect(accuracyPercent(1)).toBe(100);
    expect(accuracyPercent(0.29)).toBe(29);
    expect(accuracyPercent(2 / 3)).toBe(66.6);
    expect(formatAccuracy(419 / 420, 'de-DE')).toBe('99,7');
    expect(formatAccuracy(0.5, 'en-US')).toBe('50');
  });

  it('formats the run clock', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65_400)).toBe('1:05');
    expect(formatClock(3_723_000)).toBe('1:02:03');
    expect(formatClock(-5)).toBe('0:00');
  });

  it('adds up clock time only while it runs', () => {
    let clock = setClockRunning(IDLE_CLOCK, true, 1_000);
    expect(clockElapsed(clock, 4_000)).toBe(3_000);
    clock = setClockRunning(clock, false, 5_000);
    expect(clockElapsed(clock, 60_000)).toBe(4_000);
    expect(setClockRunning(clock, false, 70_000)).toBe(clock);
    clock = setClockRunning(clock, true, 70_000);
    expect(setClockRunning(clock, true, 80_000)).toBe(clock);
    expect(clockElapsed(clock, 71_500)).toBe(5_500);
  });
});

describe('normal typing engine', () => {
  it('compares typed characters with the text position by position', () => {
    const state = typeCharacters(createTypingState('cat dog'), 'cut');
    expect(state.typed).toBe('cut');
    expect(state.keystrokes).toBe(3);
    expect(state.errors).toBe(1);
    expect(characterStatus(state, 0)).toBe('correct');
    expect(characterStatus(state, 1)).toBe('wrong');
    expect(characterStatus(state, 3)).toBe('current');
    expect(characterStatus(state, 4)).toBe('pending');
    expect(nextCharacter(state)).toBe(' ');
    expect(correctCharacters(state)).toBe(2);
  });

  it('keeps corrected mistakes as errors after Backspace', () => {
    let state = typeCharacters(createTypingState('cat'), 'cu');
    state = deleteBackward(state);
    expect(state.typed).toBe('c');
    state = typeCharacters(state, 'at');
    expect(state.finished).toBe(true);
    expect(correctCharacters(state)).toBe(3);
    expect(state.keystrokes).toBe(4);
    expect(state.errors).toBe(1);
    expect(typingStats(state, 60_000).accuracy).toBe(0.75);
  });

  it('removes several characters and never goes below the start', () => {
    const state = typeCharacters(createTypingState('apple pie'), 'app');
    expect(deleteBackward(state, 2).typed).toBe('a');
    expect(deleteBackward(state, 10).typed).toBe('');
    expect(deleteBackward(createTypingState('x'))).toEqual(createTypingState('x'));
  });

  it('deletes back to the start of the word with Ctrl+Backspace', () => {
    const middle = typeCharacters(createTypingState('red green blue'), 'red gr');
    expect(deleteWordBackward(middle).typed).toBe('red ');
    const afterSpace = typeCharacters(createTypingState('red green blue'), 'red ');
    expect(deleteWordBackward(afterSpace).typed).toBe('');
  });

  it('finishes on the last position, right or wrong, and then ignores input', () => {
    const done = typeCharacters(createTypingState('ab'), 'aXYZ');
    expect(done.typed).toBe('aX');
    expect(done.finished).toBe(true);
    expect(done.keystrokes).toBe(2);
    expect(typeCharacters(done, 'q')).toBe(done);
    expect(deleteBackward(done)).toBe(done);
    expect(characterStatus(done, 2)).toBe('pending');
    expect(nextCharacter(done)).toBeUndefined();
  });

  it('can be finished early', () => {
    const early = finishTyping(typeCharacters(createTypingState('one two'), 'one'));
    expect(early.finished).toBe(true);
    expect(finishTyping(early)).toBe(early);
    expect(typingProgress(early)).toBeCloseTo(3 / 7);
  });

  it('counts the words of the text and the ones typed completely', () => {
    const state = typeCharacters(createTypingState('one two three'), 'one tw');
    expect(wordCounts(state)).toEqual({ total: 3, done: 1 });
    expect(wordCounts(typeCharacters(state, 'o'))).toEqual({ total: 3, done: 2 });
  });

  it('measures speed from correct characters over the run clock', () => {
    const state = typeCharacters(createTypingState('the quick brown fox'), 'the quick brown fox');
    expect(typingStats(state, 6_000)).toEqual({
      wpm: 38,
      accuracy: 1,
      characters: 19,
      errors: 0,
      elapsedMs: 6_000,
    });
  });
});

describe('typing result', () => {
  const finished = typeCharacters(createTypingState('cat dog'), 'cat dug');

  it('summarises a normal run', () => {
    expect(normalResult(finished, 12_000, 15_000)).toEqual({
      mode: 'normal',
      wpm: 6,
      accuracy: 6 / 7,
      characters: 6,
      errors: 1,
      keystrokes: 7,
      elapsedMs: 12_000,
      activeMs: 15_000,
      totalItems: 2,
      completedItems: 2,
    });
  });

  it('stores a normal run as one completed activity session', () => {
    const input = activitySessionInput(normalResult(finished, 12_000, 15_000), {
      title: '  Mistake words ',
      localDate: '2026-11-28',
    });
    expect(input).toEqual({
      kind: 'typing',
      mode: 'normal',
      title: 'Mistake words',
      localDate: '2026-11-28',
      activeMs: 15_000,
      isCompleted: true,
      totalItems: 2,
      completedItems: 2,
      meta: { wpm: 6, accuracy: 0.8571, characters: 6, errors: 1 },
    });
  });

  it('adds score, level and the material for a game', () => {
    let rain = createRain(['go'], { lanes: 3, slowMotion: false, seed: 1 });
    rain = {
      ...rain,
      words: [{ id: 1, text: 'go', lane: 0, progress: 0.5, typed: 0 }],
      nextId: 2,
    };
    rain = typeRain(typeRain(rain, 'g').state, 'o').state;
    const result = rainResult({ ...rain, elapsedMs: 3_000 }, 4_000);
    expect(result).toMatchObject({ mode: 'game', score: 20, level: 1, characters: 2 });
    const input = activitySessionInput(result, {
      title: 'Story',
      localDate: '2026-11-28',
      materialId: 12,
    });
    expect(input).toMatchObject({
      mode: 'game',
      materialId: 12,
      totalItems: 1,
      completedItems: 1,
      meta: { wpm: 8, accuracy: 1, characters: 2, errors: 0, score: 20, level: 1 },
    });
  });

  it('caps the active time and the stored title', () => {
    const long = { ...normalResult(finished, 1_000, 99_999_999), activeMs: 99_999_999 };
    const input = activitySessionInput(long, { title: 'x'.repeat(300), localDate: '2026-11-28' });
    expect(input.activeMs).toBe(PRACTICE_LIMITS.activityActiveMs);
    expect(input.title).toHaveLength(200);
  });

  it('does not keep a run without keystrokes', () => {
    const empty = normalResult(finishTyping(createTypingState('cat')), 0, 0);
    expect(isWorthSaving(empty)).toBe(false);
    expect(isWorthSaving(normalResult(finished, 1_000, 1_000))).toBe(true);
  });

  it('reads the stored numbers back and skips anything else', () => {
    expect(
      readTypingMeta({ wpm: 42, accuracy: 0.95, score: 'high', level: Number.NaN, extra: 1 }),
    ).toEqual({ wpm: 42, accuracy: 0.95 });
  });
});
