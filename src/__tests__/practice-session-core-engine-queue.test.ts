import { describe, expect, it } from 'vitest';
import type { AnsweredStep, WordSessionMode, WordSessionState } from 'src/models/practice';
import { createWordSessionEngine } from 'src/services/practice/sessions/word-session-engine';
import {
  currentWord,
  isSessionComplete,
  previousEntry,
  progressCounts,
} from 'src/services/practice/sessions/word-session-progress';
import { wordSessionSettings } from 'src/services/practice/sessions/word-session-state';
import type {
  WordSessionEngine,
  WordSessionSettings,
} from 'src/services/practice/sessions/word-session-types';
import { makePracticeWord, makeWordSessionState } from './practice-fixtures';

const SETTINGS: WordSessionSettings = {
  wrongLoop: true,
  requireCorrection: true,
  continuous: false,
  studyMode: false,
};

function stateFor(mode: WordSessionMode, count: number): WordSessionState {
  const state = makeWordSessionState(count);
  return { ...state, session: { ...state.session, mode } };
}

function engineFor(mode: WordSessionMode, state: WordSessionState = stateFor(mode, 3)) {
  return createWordSessionEngine({ ...state, session: { ...state.session, mode } }, SETTINGS, 0);
}

/** Current item first, then the queue: 'apple:dictation'. */
const plan = (engine: WordSessionEngine): string[] =>
  [...(engine.current ? [engine.current.item] : []), ...engine.queue].map(
    (item) => `${item.wordKey}:${item.step}`,
  );

const answered = (
  wordKey: string,
  mode: AnsweredStep['mode'],
  isCorrect: boolean,
  extra: Partial<AnsweredStep> = {},
): AnsweredStep => ({ wordKey, mode, isCorrect, ...extra });

describe('word session engine: steps per mode', () => {
  it('gives every word one dictation step in run order and shows the first one', () => {
    const engine = engineFor('dictation');
    expect(plan(engine)).toEqual(['apple:dictation', 'river:dictation', 'bright:dictation']);
    expect(engine.current).toMatchObject({ phase: 'answering', shownAt: 0, correctionTries: 0 });
    expect(currentWord(engine)?.headword).toBe('apple');
    expect(isSessionComplete(engine)).toBe(false);
  });

  it.each(['recall', 'listen_choice', 'read_choice'] as const)(
    'gives one %s step per word',
    (mode) => {
      expect(plan(engineFor(mode))).toEqual([`apple:${mode}`, `river:${mode}`, `bright:${mode}`]);
    },
  );

  it('leaves out of recall the words without a definition', () => {
    const state = stateFor('recall', 3);
    const words = state.words.map((word, index) =>
      index === 1 ? { ...word, definition: '  ' } : word,
    );
    expect(plan(engineFor('recall', { ...state, words }))).toEqual([
      'apple:recall',
      'bright:recall',
    ]);
  });

  it('leaves out of choice modes the words without usable options', () => {
    const state = stateFor('listen_choice', 3);
    const noOptions = { ...state.words[0]! };
    delete noOptions.options;
    const foreignOptions = {
      ...state.words[1]!,
      options: state.words[1]!.options!.map((option) => ({ ...option, wordKey: 'other' })),
    };
    const engine = engineFor('listen_choice', {
      ...state,
      words: [noOptions, foreignOptions, state.words[2]!],
    });
    expect(plan(engine)).toEqual(['bright:listen_choice']);
    expect(engine.words.map((word) => word.wordKey)).toEqual(['bright']);
  });

  it('runs smart mode in rounds of ten: listen-choice for the round, then dictation', () => {
    const engine = engineFor('smart', stateFor('smart', 25));
    const steps = plan(engine);
    const keys = engine.words.map((word) => word.wordKey);
    const round = (from: number, to: number) => [
      ...keys.slice(from, to).map((key) => `${key}:listen_choice`),
      ...keys.slice(from, to).map((key) => `${key}:dictation`),
    ];
    expect(steps).toEqual([...round(0, 10), ...round(10, 20), ...round(20, 25)]);
  });

  it('gives a word without options only the dictation step of its round in smart mode', () => {
    const state = stateFor('smart', 3);
    const river = { ...state.words[1]! };
    delete river.options;
    const engine = engineFor('smart', {
      ...state,
      words: [state.words[0]!, river, state.words[2]!],
    });
    expect(plan(engine)).toEqual([
      'apple:listen_choice',
      'bright:listen_choice',
      'apple:dictation',
      'river:dictation',
      'bright:dictation',
    ]);
    expect(engine.steps.river).toEqual(['dictation']);
    expect(engine.steps.apple).toEqual(['listen_choice', 'dictation']);
  });

  it('has nothing to do in walkman mode', () => {
    const engine = engineFor('walkman');
    expect(engine.words).toEqual([]);
    expect(isSessionComplete(engine)).toBe(true);
    expect(currentWord(engine)).toBeUndefined();
  });

  it('runs an unknown mode as dictation and keeps the first of duplicated words', () => {
    const state = stateFor('dictation', 2);
    const duplicate = makePracticeWord({ headword: 'apple', definition: 'n. 另一个' });
    const engine = createWordSessionEngine(
      {
        ...state,
        session: { ...state.session, mode: 'unknown' },
        words: [...state.words, duplicate],
      },
      SETTINGS,
      0,
    );
    expect(engine.mode).toBe('dictation');
    expect(plan(engine)).toEqual(['apple:dictation', 'river:dictation']);
    expect(engine.words[0]?.definition).toBe(state.words[0]?.definition);
  });

  it('takes its rules from the practice preferences', () => {
    const settings = wordSessionSettings({
      answer: {
        wrongLoop: false,
        requireCorrection: true,
        keepAnswerVisible: true,
        autoSubmit: true,
        shuffle: false,
        continuous: true,
        continuousGapSeconds: 5,
        playRate: 1,
        playCount: 1,
      },
      display: {
        studyMode: true,
        showExample: true,
        showPhonetic: false,
        showMeaning: true,
        showSyllables: true,
        fontScale: 1,
      },
    });
    expect(settings).toEqual({
      wrongLoop: false,
      requireCorrection: true,
      continuous: true,
      studyMode: true,
    });
  });
});

describe('word session engine: resuming', () => {
  it('skips the steps that already had a first try', () => {
    const state = { ...stateFor('dictation', 3), answered: [answered('apple', 'dictation', true)] };
    const engine = engineFor('dictation', state);
    expect(plan(engine)).toEqual(['river:dictation', 'bright:dictation']);
    expect(engine.records.apple).toMatchObject({
      firstTries: { dictation: true },
      outcome: 'correct',
    });
    expect(progressCounts(engine)).toEqual({
      totalItems: 3,
      completedItems: 1,
      correctItems: 1,
      wrongItems: 0,
    });
  });

  it('continues a smart word with the steps it still lacks, in its round', () => {
    const state = {
      ...stateFor('smart', 3),
      answered: [
        answered('apple', 'listen_choice', true),
        answered('river', 'listen_choice', false, { wordOutcome: 'wrong' }),
      ],
    };
    const engine = engineFor('smart', state);
    expect(plan(engine)).toEqual([
      'bright:listen_choice',
      'apple:dictation',
      'river:dictation',
      'bright:dictation',
    ]);
    expect(engine.records.apple?.outcome).toBeNull();
    expect(engine.records.river?.outcome).toBe('wrong');
    expect(progressCounts(engine).completedItems).toBe(0);
  });

  it('restores outcomes, wrong answers and the history from the recorded first tries', () => {
    const state = {
      ...stateFor('dictation', 3),
      answered: [
        answered('apple', 'dictation', false, { answer: 'aple', wordOutcome: 'wrong' }),
        answered('river', 'dictation', true, { answer: 'river' }),
      ],
    };
    const engine = engineFor('dictation', state);
    expect(engine.records.apple).toMatchObject({ outcome: 'wrong', wrongAnswers: ['aple'] });
    // No outcome was sent with the right answer: it is derived with the same rule.
    expect(engine.records.river?.outcome).toBe('correct');
    expect(previousEntry(engine)).toMatchObject({ isCorrect: true, answer: 'river' });
    expect(previousEntry(engine)?.word.headword).toBe('river');
  });

  it('ignores recorded tries of other words, of other steps and repeated ones', () => {
    const state = {
      ...stateFor('dictation', 2),
      answered: [
        answered('nowhere', 'dictation', true),
        answered('apple', 'recall', false),
        answered('apple', 'dictation', true),
        answered('apple', 'dictation', false, { wordOutcome: 'wrong' }),
      ],
    };
    const engine = engineFor('dictation', state);
    expect(engine.records.apple).toMatchObject({
      firstTries: { dictation: true },
      outcome: 'correct',
    });
    expect(engine.history).toHaveLength(1);
    expect(plan(engine)).toEqual(['river:dictation']);
  });

  it('is complete when every step of every word had a first try', () => {
    const state = {
      ...stateFor('dictation', 2),
      answered: [answered('apple', 'dictation', true), answered('river', 'dictation', true)],
    };
    const engine = engineFor('dictation', state);
    expect(isSessionComplete(engine)).toBe(true);
    expect(progressCounts(engine)).toMatchObject({ completedItems: 2, correctItems: 2 });
  });
});
