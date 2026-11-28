import { describe, expect, it } from 'vitest';
import type { WordSessionMode } from 'src/models/practice';
import {
  dontKnow,
  submitChoice,
  submitTyped,
} from 'src/services/practice/sessions/word-session-answers';
import { createWordSessionEngine } from 'src/services/practice/sessions/word-session-engine';
import { advance } from 'src/services/practice/sessions/word-session-flow';
import { buildSummary } from 'src/services/practice/sessions/word-session-progress';
import { effectiveRules, updateSettings } from 'src/services/practice/sessions/word-session-state';
import type {
  AttemptDraft,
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

function engineFor(
  mode: WordSessionMode,
  count: number,
  settings: Partial<WordSessionSettings> = {},
) {
  const state = makeWordSessionState(count);
  return createWordSessionEngine(
    { ...state, session: { ...state.session, mode } },
    { ...SETTINGS, ...settings },
    0,
  );
}

/** Current item first, then the queue; loop tries end with '*' and their streak. */
const plan = (engine: WordSessionEngine): string[] =>
  [...(engine.current ? [engine.current.item] : []), ...engine.queue].map((item) =>
    item.loop ? `${item.wordKey}*${item.loopStreak}` : item.wordKey,
  );

/** Answers the current dictation step right or wrong and moves on; collects the attempts. */
function answer(engine: WordSessionEngine, right: boolean, attempts: AttemptDraft[] = []) {
  const headword = engine.words.find((w) => w.wordKey === engine.current?.item.wordKey)?.headword;
  const update = submitTyped(engine, right ? (headword ?? '') : 'wrong');
  attempts.push(...update.attempts);
  return advance(update.engine).engine;
}

describe('wrong-word loop', () => {
  it('brings a wrong word back as the fourth next item', () => {
    const engine = answer(engineFor('dictation', 6), false);
    expect(plan(engine)).toEqual(['river', 'bright', 'travel', 'apple*0', 'quiet', 'market']);
  });

  it('puts the word at the end when fewer items are left', () => {
    const engine = answer(engineFor('dictation', 3), false);
    expect(plan(engine)).toEqual(['river', 'bright', 'apple*0']);
  });

  it('lets the word go after two right loop tries in a row', () => {
    const attempts: AttemptDraft[] = [];
    let engine = answer(engineFor('dictation', 1), false, attempts);
    expect(plan(engine)).toEqual(['apple*0']);
    engine = answer(engine, true, attempts);
    expect(plan(engine)).toEqual(['apple*1']);
    engine = answer(engine, true, attempts);
    expect(engine.current).toBeNull();
    expect(attempts.map((a) => [a.isCorrect, a.isFirstTry, a.wordOutcome ?? null])).toEqual([
      [false, true, 'wrong'],
      [true, false, null],
      [true, false, null],
    ]);
  });

  it('starts counting again after a wrong loop try', () => {
    let engine = answer(engineFor('dictation', 1), false);
    engine = answer(engine, true);
    engine = answer(engine, false);
    expect(plan(engine)).toEqual(['apple*0']);
    engine = answer(answer(engine, true), true);
    expect(engine.current).toBeNull();
    expect(buildSummary(engine).wrongWords[0]?.answers).toEqual(['wrong']);
  });

  it('repeats only the step that failed', () => {
    const smart = engineFor('smart', 2);
    const wrongChoice = advance(submitChoice(smart, 2).engine).engine;
    expect(
      wrongChoice.queue.map((item) => `${item.wordKey}:${item.step}:${String(item.loop)}`),
    ).toEqual(['apple:dictation:false', 'river:dictation:false', 'apple:listen_choice:true']);
  });

  it('keeps loop tries for "don\'t know" too', () => {
    const engine = advance(dontKnow(engineFor('dictation', 2)).engine).engine;
    expect(plan(engine)).toEqual(['river', 'apple*0']);
  });

  it('does nothing when the loop is off', () => {
    const engine = answer(engineFor('dictation', 3, { wrongLoop: false }), false);
    expect(plan(engine)).toEqual(['river', 'bright']);
  });
});

describe('continuous dictation and study mode', () => {
  it('turns the loop and the correction off in continuous dictation', () => {
    const engine = engineFor('dictation', 3, { continuous: true, requireCorrection: true });
    expect(effectiveRules(engine)).toEqual({
      continuous: true,
      studyMode: false,
      loop: false,
      correction: false,
      postsAttempts: true,
    });
    const wrong = submitTyped(engine, 'nope');
    expect(wrong.engine.current?.phase).toBe('wrong');
    expect(plan(advance(wrong.engine).engine)).toEqual(['river', 'bright']);
  });

  it('skips a word without an attempt when continuous dictation submits an empty answer', () => {
    const update = submitTyped(engineFor('dictation', 2, { continuous: true }), '   ');
    expect(update).toMatchObject({ event: 'moved', attempts: [] });
    expect(update.engine.current?.item.wordKey).toBe('river');
    expect(update.engine.records.apple?.skipped).toBe(true);
    expect(buildSummary(update.engine).skippedWords.map((word) => word.wordKey)).toEqual(['apple']);
  });

  it('applies continuous dictation to the dictation mode only', () => {
    const smart = engineFor('smart', 2, { continuous: true, requireCorrection: true });
    expect(effectiveRules(smart)).toMatchObject({
      continuous: false,
      loop: true,
      correction: true,
    });
  });

  it('posts nothing in study mode, with loop and correction off, but keeps the results', () => {
    const engine = engineFor('dictation', 2, { studyMode: true, requireCorrection: true });
    expect(effectiveRules(engine)).toEqual({
      continuous: false,
      studyMode: true,
      loop: false,
      correction: false,
      postsAttempts: false,
    });
    const wrong = submitTyped(engine, 'nope');
    expect(wrong.attempts).toEqual([]);
    expect(wrong.engine.current?.phase).toBe('wrong');
    const done = submitTyped(advance(wrong.engine).engine, 'river');
    expect(done.attempts).toEqual([]);
    expect(buildSummary(advance(done.engine).engine)).toMatchObject({ correct: 1, wrong: 1 });
  });

  it('drops the queued loop tries when the loop is turned off during the session', () => {
    const engine = answer(engineFor('dictation', 3), false);
    expect(plan(updateSettings(engine, { ...SETTINGS, wrongLoop: false }))).toEqual([
      'river',
      'bright',
    ]);
    expect(plan(updateSettings(engine, { ...SETTINGS, studyMode: true }))).toEqual([
      'river',
      'bright',
    ]);
    const kept = updateSettings(engine, { ...SETTINGS, requireCorrection: true });
    expect(plan(kept)).toEqual(['river', 'bright', 'apple*0']);
    expect(kept.settings.requireCorrection).toBe(true);
  });
});
