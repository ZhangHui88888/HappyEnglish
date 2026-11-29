import { describe, expect, it } from 'vitest';
import type { WordSessionMode, WordSessionState } from 'src/models/practice';
import {
  correctOptionIndex,
  isTypedAnswerCorrect,
  normalizeTypedAnswer,
} from 'src/services/practice/sessions/word-answer';
import {
  dontKnow,
  submitChoice,
  submitTyped,
} from 'src/services/practice/sessions/word-session-answers';
import { createWordSessionEngine } from 'src/services/practice/sessions/word-session-engine';
import { advance, submitCorrection } from 'src/services/practice/sessions/word-session-flow';
import type {
  AttemptDraft,
  WordSessionEngine,
  WordSessionSettings,
  WordSessionUpdate,
} from 'src/services/practice/sessions/word-session-types';
import { makeWordSessionState } from './practice-fixtures';

const SETTINGS: WordSessionSettings = {
  wrongLoop: false,
  requireCorrection: true,
  continuous: false,
  studyMode: false,
};

function engineFor(
  mode: WordSessionMode,
  count = 3,
  settings: Partial<WordSessionSettings> = {},
  state: WordSessionState = makeWordSessionState(count),
): WordSessionEngine {
  const session = { ...state.session, mode };
  return createWordSessionEngine({ ...state, session }, { ...SETTINGS, ...settings }, 1_000);
}

/** Runs the commands in order, collecting every attempt. */
function run(
  engine: WordSessionEngine,
  ...commands: Array<(e: WordSessionEngine) => WordSessionUpdate>
) {
  const attempts: AttemptDraft[] = [];
  let current = engine;
  for (const command of commands) {
    const update = command(current);
    attempts.push(...update.attempts);
    current = update.engine;
  }
  return { engine: current, attempts };
}

describe('typed answer check', () => {
  it('trims, collapses spaces, ignores case and treats curly apostrophes as straight', () => {
    expect(normalizeTypedAnswer('  Give \t  UP ')).toBe('give up');
    expect(normalizeTypedAnswer('don’t')).toBe("don't");
    expect(isTypedAnswerCorrect(' APPLE ', 'apple')).toBe(true);
    expect(isTypedAnswerCorrect('o‘clock', "o'clock")).toBe(true);
    expect(isTypedAnswerCorrect('give  up', 'give up')).toBe(true);
  });

  it('changes nothing else: hyphens, accents and full-width letters stay different', () => {
    expect(isTypedAnswerCorrect('give-up', 'give up')).toBe(false);
    expect(isTypedAnswerCorrect('cafe', 'café')).toBe(false);
    expect(isTypedAnswerCorrect('ａｐｐｌｅ', 'apple')).toBe(false);
    expect(isTypedAnswerCorrect('apples', 'apple')).toBe(false);
  });

  it('never accepts an empty answer', () => {
    expect(isTypedAnswerCorrect('   ', '')).toBe(false);
  });

  it('finds the correct option by word key', () => {
    const [apple, river] = makeWordSessionState(2).words;
    expect(correctOptionIndex(apple!)).toBe(0);
    expect(correctOptionIndex(river!)).toBe(1);
    const bare = { ...apple! };
    delete bare.options;
    expect(correctOptionIndex(bare)).toBe(-1);
  });
});

describe('typed steps', () => {
  it('judges a right answer, posts it with the outcome and moves on after advance', () => {
    const engine = engineFor('dictation');
    const update = submitTyped(engine, '  Apple ', 1_850.4);
    expect(update.event).toBe('correct');
    expect(update.engine.current).toMatchObject({ phase: 'correct', answer: 'Apple' });
    expect(update.attempts).toEqual([
      {
        wordKey: 'apple',
        mode: 'dictation',
        isCorrect: true,
        isFirstTry: true,
        wordOutcome: 'correct',
        answer: 'Apple',
        responseMs: 850,
      },
    ]);
    const next = advance(update.engine, 2_000);
    expect(next.event).toBe('moved');
    expect(next.engine.current).toMatchObject({ phase: 'answering', shownAt: 2_000 });
    expect(next.engine.current?.item.wordKey).toBe('river');
    expect(next.attempts).toEqual([]);
  });

  it('enters forced correction after a wrong answer and only lets the right spelling through', () => {
    const wrong = submitTyped(engineFor('dictation'), 'aple  pie', 1_500);
    expect(wrong.event).toBe('wrong');
    expect(wrong.engine.current).toMatchObject({ phase: 'correcting', answer: 'aple pie' });
    expect(wrong.attempts).toEqual([
      expect.objectContaining({ isCorrect: false, wordOutcome: 'wrong', answer: 'aple pie' }),
    ]);

    const retry = submitCorrection(wrong.engine, 'appel');
    expect(retry.event).toBe('retry');
    expect(retry.engine.current?.correctionTries).toBe(1);
    expect(retry.attempts).toEqual([]);
    expect(submitCorrection(retry.engine, '   ').event).toBe('ignored');

    const corrected = submitCorrection(retry.engine, 'APPLE');
    expect(corrected.event).toBe('updated');
    expect(corrected.attempts).toEqual([]);
    expect(corrected.engine.current).toMatchObject({
      phase: 'corrected',
      answer: 'aple pie',
      item: { wordKey: 'apple' },
    });
  });

  it('stays on a corrected word until advance; typing more does nothing', () => {
    const wrong = submitTyped(engineFor('dictation'), 'aple');
    const corrected = submitCorrection(wrong.engine, 'apple').engine;
    expect(submitCorrection(corrected, 'apple').event).toBe('ignored');
    expect(submitTyped(corrected, 'apple').event).toBe('ignored');

    const next = advance(corrected);
    expect(next.event).toBe('moved');
    expect(next.attempts).toEqual([]);
    expect(next.engine.current).toMatchObject({ phase: 'answering', item: { wordKey: 'river' } });
  });

  it('leaves the correction with advance (the skip action)', () => {
    const wrong = submitTyped(engineFor('dictation'), 'x');
    expect(advance(wrong.engine).engine.current?.item.wordKey).toBe('river');
  });

  it('shows a wrong answer without correction when forced correction is off', () => {
    const wrong = submitTyped(engineFor('dictation', 3, { requireCorrection: false }), 'x');
    expect(wrong.engine.current?.phase).toBe('wrong');
    expect(submitCorrection(wrong.engine, 'apple').event).toBe('ignored');
    expect(advance(wrong.engine).event).toBe('moved');
  });

  it('ignores empty answers, answers outside the answering phase and typed answers to choices', () => {
    const engine = engineFor('dictation');
    expect(submitTyped(engine, '  ')).toMatchObject({ event: 'ignored', engine, attempts: [] });
    const answeredEngine = submitTyped(engine, 'apple').engine;
    expect(submitTyped(answeredEngine, 'apple').event).toBe('ignored');
    expect(advance(engine).event).toBe('ignored');
    expect(submitTyped(engineFor('listen_choice'), 'apple').event).toBe('ignored');
  });

  it('handles recall like dictation', () => {
    const update = submitTyped(engineFor('recall'), 'apple', 1_200);
    expect(update.attempts[0]).toMatchObject({
      mode: 'recall',
      isCorrect: true,
      wordOutcome: 'correct',
    });
  });

  it('turns "don\'t know" into a wrong answer without input', () => {
    const update = dontKnow(engineFor('dictation'), 1_300);
    expect(update.engine.current?.phase).toBe('correcting');
    expect(update.attempts).toEqual([
      {
        wordKey: 'apple',
        mode: 'dictation',
        isCorrect: false,
        isFirstTry: true,
        wordOutcome: 'wrong',
        responseMs: 300,
      },
    ]);
    expect(update.engine.records.apple?.wrongAnswers).toEqual([]);
  });

  it('never reports a negative response time', () => {
    expect(submitTyped(engineFor('dictation'), 'apple', 0).attempts[0]?.responseMs).toBe(0);
  });
});

describe('choice steps', () => {
  it('judges the picked option and remembers it for the marking', () => {
    const engine = engineFor('listen_choice');
    const right = submitChoice(engine, 0, 1_400);
    expect(right.event).toBe('correct');
    expect(right.engine.current).toMatchObject({ phase: 'correct', chosenIndex: 0, answer: '' });
    expect(right.attempts).toEqual([
      {
        wordKey: 'apple',
        mode: 'listen_choice',
        isCorrect: true,
        isFirstTry: true,
        wordOutcome: 'correct',
        responseMs: 400,
      },
    ]);

    const wrong = submitChoice(engine, 2);
    expect(wrong.event).toBe('wrong');
    // Choices never enter the forced correction.
    expect(wrong.engine.current).toMatchObject({ phase: 'wrong', chosenIndex: 2 });
    expect(wrong.attempts[0]).toMatchObject({ isCorrect: false, wordOutcome: 'wrong' });
    expect(wrong.attempts[0]).not.toHaveProperty('answer');
  });

  it('accepts "don\'t know" as a wrong answer', () => {
    const update = dontKnow(engineFor('read_choice'));
    expect(update.engine.current).toMatchObject({ phase: 'wrong', chosenIndex: null });
    expect(update.attempts[0]).toMatchObject({ mode: 'read_choice', isCorrect: false });
  });

  it('ignores options that do not exist and picks on typed steps', () => {
    const engine = engineFor('listen_choice');
    for (const index of [-1, 4, 1.5, Number.NaN]) {
      expect(submitChoice(engine, index).event).toBe('ignored');
    }
    expect(submitChoice(engineFor('dictation'), 0).event).toBe('ignored');
  });
});

describe('word outcomes in smart mode', () => {
  const smart = () => engineFor('smart', 2);

  it('puts the right outcome on the dictation try when both steps were right', () => {
    const { attempts } = run(
      smart(),
      (e) => submitChoice(e, 0),
      advance,
      (e) => submitChoice(e, 1),
      advance,
      (e) => submitTyped(e, 'apple'),
      advance,
      (e) => submitTyped(e, 'river'),
    );
    expect(attempts.map((a) => [a.wordKey, a.mode, a.wordOutcome ?? null])).toEqual([
      ['apple', 'listen_choice', null],
      ['river', 'listen_choice', null],
      ['apple', 'dictation', 'correct'],
      ['river', 'dictation', 'correct'],
    ]);
  });

  it('puts the wrong outcome on the first wrong first try only', () => {
    const { attempts, engine } = run(
      smart(),
      (e) => submitChoice(e, 3),
      advance,
      (e) => submitChoice(e, 1),
      advance,
      (e) => submitTyped(e, 'apple'),
      advance,
      (e) => submitTyped(e, 'rivr'),
    );
    expect(attempts.map((a) => [a.wordKey, a.mode, a.wordOutcome ?? null])).toEqual([
      ['apple', 'listen_choice', 'wrong'],
      ['river', 'listen_choice', null],
      ['apple', 'dictation', null],
      ['river', 'dictation', 'wrong'],
    ]);
    expect(engine.records.apple?.outcome).toBe('wrong');
    expect(engine.records.river?.outcome).toBe('wrong');
  });

  it('gives a word without options its outcome on the dictation step', () => {
    const state = makeWordSessionState(1);
    const apple = { ...state.words[0]! };
    delete apple.options;
    const engine = engineFor('smart', 1, {}, { ...state, words: [apple] });
    expect(submitTyped(engine, 'apple').attempts[0]).toMatchObject({
      mode: 'dictation',
      wordOutcome: 'correct',
    });
  });

  it('sends exactly one outcome per word, whatever the answers', () => {
    let engine = engineFor('smart', 12, { wrongLoop: true });
    const attempts: AttemptDraft[] = [];
    for (let turn = 0; engine.current && turn < 500; turn += 1) {
      const { item } = engine.current;
      // Every third first try is wrong; loop tries are right, so the loop always ends.
      const answerRight = item.loop || turn % 3 !== 0;
      const word = engine.words.find((w) => w.wordKey === item.wordKey)!;
      const right = correctOptionIndex(word);
      const update =
        item.step === 'listen_choice'
          ? submitChoice(engine, answerRight ? right : (right + 1) % 4)
          : submitTyped(engine, answerRight ? word.headword : 'nope');
      attempts.push(...update.attempts);
      engine = advance(update.engine).engine;
    }
    expect(engine.current).toBeNull();
    const outcomes = attempts.filter((attempt) => attempt.wordOutcome !== undefined);
    expect(outcomes.map((attempt) => attempt.wordKey).sort()).toEqual(
      engine.words.map((word) => word.wordKey).sort(),
    );
    expect(outcomes.every((attempt) => attempt.isFirstTry)).toBe(true);
  });
});
