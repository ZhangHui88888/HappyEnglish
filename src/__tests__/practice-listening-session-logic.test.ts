import { describe, expect, it } from 'vitest';
import {
  listeningRunKey,
  parseListeningQuery,
  sameListeningConfig,
} from 'src/pages/practice-session/listening/listening-session-config';
import {
  nameHints,
  paragraphEnds,
  scopeSentences,
  startIndex,
  summarizeSentences,
  toPercent,
} from 'src/pages/practice-session/listening/listening-sentences';
import { comboLabel } from 'src/pages/practice-session/listening/listening-shortcut-hints';
import { makeListeningSentence, makeSentenceError } from './practice-listening-session-fixtures';

describe('listening session URL', () => {
  it('reads a material session with its mode, scope and start sentence', () => {
    expect(parseListeningQuery({ material: '45', mode: 'dictation', from: '3' })).toEqual({
      materialId: 45,
      mode: 'dictation',
      scope: 'all',
      from: 3,
    });
    expect(
      parseListeningQuery({ material: ['45', '9'], mode: 'playback', scope: 'review' }),
    ).toEqual({ materialId: 45, mode: 'playback', scope: 'review' });
  });

  it('reads the sentence mistake book, which is dictation only', () => {
    expect(parseListeningQuery({ scope: 'errors', mode: 'dictation', material: '4' })).toEqual({
      mode: 'dictation',
      scope: 'errors',
    });
    expect(parseListeningQuery({ scope: 'errors', mode: 'marking' })).toBeUndefined();
  });

  it('rejects incomplete or invalid links and ignores an invalid start', () => {
    expect(parseListeningQuery({ mode: 'marking' })).toBeUndefined();
    expect(parseListeningQuery({ material: '45' })).toBeUndefined();
    expect(parseListeningQuery({ material: '45', mode: 'walkman' })).toBeUndefined();
    expect(parseListeningQuery({ material: '0', mode: 'marking' })).toBeUndefined();
    expect(parseListeningQuery({ material: 'x', mode: 'marking' })).toBeUndefined();
    expect(parseListeningQuery({ material: '45', mode: 'marking', scope: 'all-of-it' })).toBe(
      undefined,
    );
    expect(parseListeningQuery({ material: '45', mode: 'marking', from: '-2' })).toEqual({
      materialId: 45,
      mode: 'marking',
      scope: 'all',
    });
  });

  it('keys runs by material (or the mistake book) and mode', () => {
    expect(listeningRunKey({ materialId: 45, mode: 'marking', scope: 'review' })).toBe(
      'listening:45:marking',
    );
    expect(listeningRunKey({ mode: 'dictation', scope: 'errors' })).toBe(
      'listening:errors:dictation',
    );
    const base = { materialId: 45, mode: 'marking', scope: 'all' } as const;
    expect(sameListeningConfig(base, { ...base })).toBe(true);
    expect(sameListeningConfig(base, { ...base, scope: 'review' })).toBe(false);
    expect(sameListeningConfig(base, { ...base, from: 2 })).toBe(false);
  });
});

describe('listening session sentences', () => {
  const rated = [
    makeListeningSentence(1, { rating: 'understood', dictationAttempts: 1, dictationLast: 1 }),
    makeListeningSentence(2, { rating: 'fuzzy' }),
    makeListeningSentence(3),
    makeListeningSentence(4, { rating: 'understood', dictationAttempts: 2, dictationLast: 0.5 }),
  ];

  it('resumes at the first open sentence of the mode unless a start is given', () => {
    expect(startIndex(rated, 'marking', 'all')).toBe(2);
    expect(startIndex(rated, 'dictation', 'all')).toBe(1);
    expect(startIndex(rated, 'marking', 'all', 4)).toBe(3);
    expect(startIndex(rated, 'marking', 'all', 99)).toBe(2);
    expect(startIndex(rated, 'playback', 'all')).toBe(0);
    expect(startIndex(rated, 'marking', 'review')).toBe(0);
    const done = rated.map((sentence) => ({ ...sentence, rating: 'lost' as const }));
    expect(startIndex(done, 'marking', 'all')).toBe(0);
  });

  it('keeps fuzzy, lost and imperfect sentences for a review', () => {
    expect(scopeSentences(rated, 'review').map((sentence) => sentence.ordinal)).toEqual([2, 4]);
    expect(scopeSentences(rated, 'all')).toHaveLength(4);
  });

  it('offers the names of a sentence as written, once each', () => {
    expect(nameHints('Jiang Chen saw Chen’s sister. JIANG left.', ['jiang', 'chen'])).toEqual([
      'Jiang',
      'Chen',
    ]);
    expect(nameHints('The wind was cold.', ['jiang'])).toEqual([]);
  });

  it('hints names without a possessive and never single letters, also from older name lists', () => {
    const oldNames = ['jiang', "chen's", 'chen', 'd', 'm'];
    expect(nameHints('Sweat slid down Jiang Chen’s forehead.', oldNames)).toEqual([
      'Jiang',
      'Chen',
    ]);
    expect(nameHints('At least a 36D…', oldNames)).toEqual([]);
  });

  it('marks the last sentence of each paragraph and of each material', () => {
    expect(paragraphEnds(rated)).toEqual([false, true, false, true]);
    const errors = [makeSentenceError(1, 7, 'A'), makeSentenceError(2, 8, 'B')];
    expect(paragraphEnds(errors)).toEqual([true, true]);
  });

  it('summarises ratings, dictation accuracy and what to review', () => {
    const summary = summarizeSentences(rated);
    expect(summary).toMatchObject({
      total: 4,
      understood: 2,
      fuzzy: 1,
      lost: 0,
      unrated: 1,
      dictated: 2,
      averageAccuracy: 0.75,
    });
    expect(summary.review.map((sentence) => sentence.ordinal)).toEqual([2, 4]);
    expect(summarizeSentences([makeListeningSentence(1)])).not.toHaveProperty('averageAccuracy');
    expect(toPercent(1 / 3)).toBe(33);
  });

  it('labels shortcut keys for the buttons', () => {
    expect(comboLabel('Ctrl+ArrowUp')).toBe('Ctrl+↑');
    expect(comboLabel('Digit1')).toBe('1');
    expect(comboLabel('Tab')).toBe('Tab');
    expect(comboLabel('')).toBe('');
  });
});
