import { describe, expect, it } from 'vitest';
import type { WordExample, WordSessionMode } from 'src/models/practice';
import { submitChoice, submitTyped } from 'src/services/practice/sessions/word-session-answers';
import { createWordSessionEngine } from 'src/services/practice/sessions/word-session-engine';
import {
  advance,
  markKnown,
  skipWord,
  undoMarkKnown,
} from 'src/services/practice/sessions/word-session-flow';
import {
  buildSummary,
  currentWord,
  isSessionComplete,
  matchesCurrentWord,
  previousEntry,
  progressCounts,
  wordStatuses,
} from 'src/services/practice/sessions/word-session-progress';
import { withExamples } from 'src/services/practice/sessions/word-session-state';
import type {
  WordSessionEngine,
  WordSessionSettings,
} from 'src/services/practice/sessions/word-session-types';
import { makeWordSessionState } from './practice-fixtures';

const SETTINGS: WordSessionSettings = {
  wrongLoop: true,
  requireCorrection: false,
  continuous: false,
  studyMode: false,
};

function engineFor(mode: WordSessionMode = 'dictation', count = 3): WordSessionEngine {
  const state = makeWordSessionState(count);
  return createWordSessionEngine({ ...state, session: { ...state.session, mode } }, SETTINGS, 0);
}

const keysOf = (engine: WordSessionEngine): string[] =>
  [...(engine.current ? [engine.current.item] : []), ...engine.queue].map((item) => item.wordKey);

const typeAndGo = (engine: WordSessionEngine, text: string) =>
  advance(submitTyped(engine, text).engine).engine;

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

describe('skipping a word', () => {
  it('leaves the word without an attempt, with all its remaining steps', () => {
    const smart = engineFor('smart', 2);
    const update = skipWord(smart, 50);
    expect(update).toMatchObject({ event: 'moved', attempts: [] });
    expect(keysOf(update.engine)).toEqual(['river', 'river']);
    expect(update.engine.current?.shownAt).toBe(50);
    expect(wordStatuses(update.engine).map((entry) => entry.status)).toEqual([
      'skipped',
      'pending',
    ]);
  });

  it('drops queued loop tries of the word and only works while answering', () => {
    const looped = typeAndGo(engineFor('dictation', 2), 'nope');
    expect(keysOf(looped)).toEqual(['river', 'apple']);
    const answered = submitTyped(looped, 'river').engine;
    expect(skipWord(answered).event).toBe('ignored');
    const afterRiver = advance(answered).engine;
    expect(keysOf(skipWord(afterRiver).engine)).toEqual([]);
  });
});

describe('marking words as known', () => {
  it('moves on when the current word is marked known, without an attempt', () => {
    const update = markKnown(engineFor(), 'apple', 70);
    expect(update).toMatchObject({ event: 'moved', attempts: [] });
    expect(keysOf(update.engine)).toEqual(['river', 'bright']);
    expect(update.engine.current?.shownAt).toBe(70);
  });

  it('takes another word out of the queue without moving', () => {
    const update = markKnown(engineFor(), 'bright');
    expect(update.event).toBe('updated');
    expect(keysOf(update.engine)).toEqual(['apple', 'river']);
    expect(progressCounts(update.engine)).toMatchObject({ totalItems: 3, completedItems: 1 });
    expect(buildSummary(update.engine).knownWords.map((word) => word.wordKey)).toEqual(['bright']);
  });

  it('ignores unknown words and words already marked', () => {
    const engine = engineFor();
    expect(markKnown(engine, 'missing').event).toBe('ignored');
    const marked = markKnown(engine, 'river').engine;
    expect(markKnown(marked, 'river').event).toBe('ignored');
    expect(undoMarkKnown(engine, 'river').event).toBe('ignored');
  });

  it('brings the word back next when the mark is undone', () => {
    const marked = markKnown(engineFor(), 'bright').engine;
    const undone = undoMarkKnown(marked, 'bright');
    expect(undone.event).toBe('updated');
    expect(keysOf(undone.engine)).toEqual(['apple', 'bright', 'river']);
    expect(undone.engine.records.bright?.known).toBe(false);
  });

  it('reopens a session that had ended because its last word was marked known', () => {
    const last = typeAndGo(typeAndGo(engineFor(), 'apple'), 'river');
    const ended = markKnown(last, 'bright', 10).engine;
    expect(isSessionComplete(ended)).toBe(true);
    const reopened = undoMarkKnown(ended, 'bright', 20);
    expect(reopened.event).toBe('moved');
    expect(reopened.engine.current).toMatchObject({ phase: 'answering', shownAt: 20 });
    expect(currentWord(reopened.engine)?.wordKey).toBe('bright');
  });

  it('only clears the mark of a word that had already answered every step', () => {
    const looped = typeAndGo(engineFor('dictation', 2), 'nope');
    const marked = markKnown(looped, 'apple').engine;
    expect(keysOf(marked)).toEqual(['river']);
    const undone = undoMarkKnown(marked, 'apple');
    expect(keysOf(undone.engine)).toEqual(['river']);
    expect(wordStatuses(undone.engine)[0]?.status).toBe('wrong');
  });
});

describe('previous word', () => {
  it('is the judged step before the current one, never the current answer', () => {
    let engine = engineFor();
    expect(previousEntry(engine)).toBeUndefined();
    engine = submitTyped(engine, 'aple').engine;
    expect(previousEntry(engine)).toBeUndefined();
    engine = advance(engine).engine;
    expect(previousEntry(engine)).toMatchObject({
      step: 'dictation',
      isCorrect: false,
      answer: 'aple',
    });
    expect(previousEntry(engine)?.word.wordKey).toBe('apple');
    engine = submitTyped(engine, 'river').engine;
    expect(previousEntry(engine)?.word.wordKey).toBe('apple');
    engine = skipWord(advance(engine).engine).engine;
    expect(previousEntry(engine)?.word.wordKey).toBe('river');
  });

  it('reports choice answers without typed text', () => {
    const engine = advance(submitChoice(engineFor('read_choice'), 0).engine).engine;
    expect(previousEntry(engine)).toMatchObject({
      step: 'read_choice',
      isCorrect: true,
      answer: '',
    });
  });
});

describe('progress and summary', () => {
  it('counts words per status for the PATCH and the word list', () => {
    let engine = engineFor('dictation', 5);
    engine = typeAndGo(engine, 'apple');
    engine = typeAndGo(engine, 'rivr');
    engine = skipWord(engine).engine;
    engine = markKnown(engine, 'quiet').engine;
    expect(wordStatuses(engine).map((entry) => [entry.word.wordKey, entry.status])).toEqual([
      ['apple', 'correct'],
      ['river', 'wrong'],
      ['bright', 'skipped'],
      ['travel', 'pending'],
      ['quiet', 'known'],
    ]);
    // river is still in the loop but has had its first try: it counts as done.
    expect(progressCounts(engine)).toEqual({
      totalItems: 5,
      completedItems: 4,
      correctItems: 1,
      wrongItems: 1,
    });
  });

  it('summarises totals, accuracy, wrong words with what was typed, skipped and known words', () => {
    let engine = engineFor('dictation', 4);
    engine = typeAndGo(engine, 'apple');
    engine = typeAndGo(engine, 'rivr');
    engine = skipWord(engine).engine;
    engine = markKnown(engine, 'travel').engine;
    engine = typeAndGo(engine, 'rivver');
    engine = typeAndGo(engine, 'river');
    engine = typeAndGo(engine, 'river');
    expect(isSessionComplete(engine)).toBe(true);
    const summary = buildSummary(engine);
    expect(summary).toMatchObject({
      total: 4,
      correct: 1,
      wrong: 1,
      skipped: 1,
      known: 1,
      accuracy: 0.5,
    });
    expect(summary.wrongWords.map(({ word, answers }) => [word.wordKey, answers])).toEqual([
      ['river', ['rivr', 'rivver']],
    ]);
    expect(summary.skippedWords.map((word) => word.wordKey)).toEqual(['bright']);
    expect(summary.knownWords.map((word) => word.wordKey)).toEqual(['travel']);
  });

  it('has no accuracy before any word has an outcome', () => {
    expect(buildSummary(engineFor()).accuracy).toBeNull();
  });

  it('tells whether the input spells the word of the current typed step', () => {
    const engine = engineFor();
    expect(matchesCurrentWord(engine, ' APPLE')).toBe(true);
    expect(matchesCurrentWord(engine, 'appl')).toBe(false);
    expect(matchesCurrentWord(engineFor('listen_choice'), 'apple')).toBe(false);
    expect(matchesCurrentWord(markKnown(engineFor('dictation', 1), 'apple').engine, 'apple')).toBe(
      false,
    );
  });
});

describe('engine data', () => {
  it('fills in harvested examples for words that have none', () => {
    const engine = engineFor();
    const bare = {
      ...engine,
      words: engine.words.map((word, index) => {
        if (index !== 1) return word;
        const copy = { ...word };
        delete copy.example;
        return copy;
      }),
    };
    const found: WordExample = {
      en: 'A river runs.',
      zh: '河在流。',
      match: 'river',
      source: 'novel',
    };
    const filled = withExamples(bare, { river: found, apple: found });
    expect(filled.words[1]?.example).toEqual(found);
    expect(filled.words[0]?.example).toEqual(engine.words[0]?.example);
    expect(withExamples(engine, { river: found })).toBe(engine);
  });

  it('never changes the engine it is given', () => {
    const engine = deepFreeze(engineFor('smart', 4));
    expect(() => {
      const wrong = submitChoice(engine, 3).engine;
      advance(wrong);
      skipWord(engine);
      markKnown(engine, 'river');
      submitTyped(engine, 'apple');
    }).not.toThrow();
    expect(keysOf(engine)).toEqual([
      'apple',
      'river',
      'bright',
      'travel',
      'apple',
      'river',
      'bright',
      'travel',
    ]);
  });
});
