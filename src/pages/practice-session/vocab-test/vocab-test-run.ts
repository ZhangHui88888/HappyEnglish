/**
 * Run of one vocabulary test, registered as `vocab-test:<id>` (SPEC rule 18): the loaded test,
 * the answers, the question on screen, the finish request and its result, the audio of a
 * listening test and the missed words with their saving. A window resize re-creates the
 * session view; the run keeps everything until the learner leaves the test. Answers and missed
 * words also have a copy in localStorage, so a reload (or a later visit) finds them again.
 */
import { effectScope, ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import type { VocabTestResult, VocabTestRun } from 'src/models/practice-plan';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { ApiError } from 'src/services/api-client';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import type { PracticeRun } from 'src/services/practice/shared/active-runs';
import {
  answerList,
  firstUnanswered,
  forgetAnswers,
  restoreAnswers,
  saveAnswers,
  type VocabTestAnswers,
} from './vocab-test-answers';
import { createVocabTestAudio, type VocabTestAudio } from './vocab-test-audio';
import {
  createMissedWordSaver,
  forgetMissed,
  rememberMissed,
  restoreMissed,
  type MissedWordSaver,
  type VocabTestMissedWord,
} from './vocab-test-missed';

export interface VocabTestSession extends PracticeRun {
  test: AsyncResource<VocabTestRun>;
  answers: ShallowRef<VocabTestAnswers>;
  /** Position of the question on screen. */
  cursor: Ref<number>;
  finishing: Ref<boolean>;
  finishError: Ref<unknown>;
  /** The answer of a successful finish: the only response that lists the missed words. */
  result: ShallowRef<VocabTestResult | undefined>;
  /** Missed words of the finished test: from the finish, or kept since then and not handled. */
  missedWords: ShallowRef<VocabTestMissedWord[] | undefined>;
  audio: VocabTestAudio;
  missed: MissedWordSaver;
  /** Answers the question on screen and moves on; the last answer finishes the test. */
  answer: (optionIndex: number | null) => void;
  /** Goes back one question to change its answer. */
  previous: () => void;
  /** Sends every answer; never rejects (a failure lands in `finishError`). */
  finish: () => Promise<void>;
  /** Saves every missed word; once all are saved the kept copy is dropped. Never rejects. */
  saveMissed: () => Promise<void>;
  /** Drops the missed words without saving them. */
  dismissMissed: () => void;
}

export const vocabTestRunKey = (testId: number): string => `vocab-test:${testId}`;

function createSession(testId: number): Omit<VocabTestSession, 'dispose'> {
  const answers = shallowRef<VocabTestAnswers>({});
  const cursor = ref(0);
  const finishing = ref(false);
  const finishError = ref<unknown>();
  const result = shallowRef<VocabTestResult>();
  const missedWords = shallowRef<VocabTestMissedWord[]>();
  const audio = createVocabTestAudio();
  const missed = createMissedWordSaver();
  let speechChecked = false;

  async function load(): Promise<VocabTestRun> {
    const run = await PracticePlanApi.getVocabTest(testId);
    if (run.test.finishedAt !== undefined) missedWords.value = restoreMissed(testId);
    answers.value = restoreAnswers(testId, run.questions);
    const next = firstUnanswered(run.questions, answers.value);
    // Every answer given but never sent: show the last question, answering it finishes.
    cursor.value = next === -1 ? Math.max(run.questions.length - 1, 0) : next;
    if (run.test.kind === 'listening' && !speechChecked) {
      speechChecked = true;
      void audio.checkSpeechService();
    }
    return run;
  }

  const test = useAsyncResource(load);

  async function finish(): Promise<void> {
    const questions = test.data.value?.questions;
    if (!questions || finishing.value) return;
    finishing.value = true;
    finishError.value = undefined;
    try {
      const response = await PracticePlanApi.finishVocabTest(
        testId,
        answerList(questions, answers.value),
      );
      rememberMissed(testId, response.missed);
      forgetAnswers(testId);
      missedWords.value = response.missed;
      result.value = response;
    } catch (error) {
      await onFinishFailed(error);
    } finally {
      finishing.value = false;
    }
  }

  async function onFinishFailed(error: unknown): Promise<void> {
    if (error instanceof ApiError && error.code === 'test_already_finished') {
      // Finished elsewhere (another tab): load it again and show its stored result.
      forgetAnswers(testId);
      await test.reload();
      return;
    }
    finishError.value = error ?? new Error('Finishing the test failed');
  }

  function answer(optionIndex: number | null): void {
    const questions = test.data.value?.questions ?? [];
    const question = questions[cursor.value];
    if (!question || finishing.value || result.value) return;
    answers.value = { ...answers.value, [question.id]: optionIndex };
    saveAnswers(testId, answers.value);
    const next = firstUnanswered(questions, answers.value);
    if (next === -1) void finish();
    else cursor.value = next;
  }

  function previous(): void {
    if (cursor.value > 0 && !finishing.value && !result.value) cursor.value -= 1;
  }

  async function saveMissed(): Promise<void> {
    const words = missedWords.value;
    if (!words) return;
    await missed.saveAll(words);
    if (words.every((word) => missed.saved.value.has(word.headword))) forgetMissed(testId);
  }

  function dismissMissed(): void {
    forgetMissed(testId);
    missedWords.value = undefined;
  }

  return {
    test,
    answers,
    cursor,
    finishing,
    finishError,
    result,
    missedWords,
    audio,
    missed,
    answer,
    previous,
    finish,
    saveMissed,
    dismissMissed,
  };
}

/** A run with its own detached effect scope; `dispose` stops the scope (and the audio). */
export function createVocabTestSession(testId: number): VocabTestSession {
  const scope = effectScope(true);
  const session = scope.run(() => createSession(testId))!;
  return { ...session, dispose: () => scope.stop() };
}
