import { describe, expect, it } from 'vitest';
import {
  BUILTIN_BOOK_TAGS,
  MODE_STEPS,
  PRACTICE_LIMITS,
  PRACTICE_VIEWS,
  WORDS_PER_CHAPTER_PRESETS,
  WORD_SESSION_MODES,
  WORD_STEP_MODES,
  type PracticeRange,
} from 'src/constants/practice';

const isRange = (value: unknown): value is PracticeRange =>
  typeof value === 'object' && value !== null && 'min' in value && 'max' in value;

describe('practice constants', () => {
  it('lists the six session modes and the four step modes', () => {
    expect(WORD_SESSION_MODES).toEqual([
      'smart',
      'dictation',
      'recall',
      'listen_choice',
      'read_choice',
      'walkman',
    ]);
    expect(WORD_STEP_MODES).toEqual(['dictation', 'recall', 'listen_choice', 'read_choice']);
  });

  it('maps every mode to its steps (SPEC 6.9)', () => {
    expect(Object.keys(MODE_STEPS).sort()).toEqual([...WORD_SESSION_MODES].sort());
    expect(MODE_STEPS).toEqual({
      smart: ['listen_choice', 'dictation'],
      dictation: ['dictation'],
      recall: ['recall'],
      listen_choice: ['listen_choice'],
      read_choice: ['read_choice'],
      walkman: [],
    });
    for (const steps of Object.values(MODE_STEPS)) {
      for (const step of steps) expect(WORD_STEP_MODES).toContain(step);
    }
  });

  it('lists the built-in book tags in list order', () => {
    expect(BUILTIN_BOOK_TAGS).toEqual(['ielts', 'toefl', 'gre', 'cet6', 'cet4', 'ky', 'gk', 'zk']);
  });

  it('lists the views of the /practice/:view route', () => {
    expect(PRACTICE_VIEWS).toEqual([
      'books',
      'mistakes',
      'favorites',
      'mastery',
      'listening',
      'typing',
      'drills',
      'stats',
      'plan',
      'vocab-test',
      'stories',
    ]);
    expect(new Set(PRACTICE_VIEWS).size).toBe(PRACTICE_VIEWS.length);
  });

  it('offers chapter-size presets inside the allowed range', () => {
    expect(WORDS_PER_CHAPTER_PRESETS).toEqual([15, 30, 50, 100, 200]);
    for (const preset of WORDS_PER_CHAPTER_PRESETS) {
      expect(preset).toBeGreaterThanOrEqual(PRACTICE_LIMITS.wordsPerChapter.min);
      expect(preset).toBeLessThanOrEqual(PRACTICE_LIMITS.wordsPerChapter.max);
    }
  });

  it('carries the ranges of the preference contract', () => {
    expect(PRACTICE_LIMITS.continuousGapSeconds).toMatchObject({ min: 3, max: 30 });
    expect(PRACTICE_LIMITS.playRate).toMatchObject({ min: 0.5, max: 1.5 });
    expect(PRACTICE_LIMITS.playCount).toMatchObject({ min: 1, max: 5 });
    expect(PRACTICE_LIMITS.volume).toMatchObject({ min: 0, max: 1 });
    expect(PRACTICE_LIMITS.fontScales).toEqual([1, 1.15, 1.3]);
    expect(PRACTICE_LIMITS.reviewDailyLimit).toMatchObject({ min: 10, max: 500 });
    expect(PRACTICE_LIMITS.walkmanGapSeconds).toMatchObject({ min: 1, max: 10 });
    expect(PRACTICE_LIMITS.slowRate).toMatchObject({ min: 0.5, max: 0.9 });
  });

  it('carries the request limits of the API contract', () => {
    expect(PRACTICE_LIMITS).toMatchObject({
      wordsPerChapter: { min: 5, max: 500 },
      bookTitleLength: 80,
      bookEntries: 5000,
      selectionWordKeys: 500,
      reviewSessionSize: { min: 1, max: 200 },
      errorSample: 100,
      pageSize: { min: 1, max: 200 },
      attemptBatch: 50,
      answerLength: 200,
      activeMsPerPatch: 120_000,
      activityActiveMs: 4 * 60 * 60 * 1000,
      sessionListLimit: 100,
      stateKeys: 200,
      masteredImportIds: 20_000,
      harvestWordKeys: 40,
      exampleBatch: 100,
      exampleLength: 300,
      speechTextLength: 300,
      materialTextLength: 20_000,
      planTitleLength: 60,
      planNoteLength: 300,
      planRangeDays: 100,
      statsDays: { min: 7, max: 90 },
      storyPromptWords: { min: 5, max: 20 },
      storyWords: { min: 1, max: 30 },
      storySentences: { min: 1, max: 40 },
      storySentenceLength: 250,
      aiExampleWords: 20,
    });
  });

  it('only contains usable ranges and positive limits', () => {
    for (const [name, limit] of Object.entries(PRACTICE_LIMITS)) {
      if (isRange(limit)) {
        expect(limit.min, name).toBeLessThan(limit.max);
        expect(limit.step, name).toBeGreaterThan(0);
      } else if (typeof limit === 'number') {
        expect(limit, name).toBeGreaterThan(0);
      } else {
        expect(limit.length, name).toBeGreaterThan(0);
      }
    }
  });
});
