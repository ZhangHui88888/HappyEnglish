/**
 * Answers of a vocabulary test. They live in the test's run and go to the server only once,
 * when the test is finished. A copy in localStorage lets an unfinished test resume at the
 * question where it was left, also after the session was closed or the page reloaded.
 */
import type { VocabTestAnswer, VocabTestQuestion } from 'src/models/practice-plan';
import { isRecord, testStorage } from './vocab-test-storage';

/** Question id → index of the chosen option, `null` for "I don't know". */
export type VocabTestAnswers = Readonly<Record<number, number | null>>;

/** Answers of the newest unfinished tests. */
const storage = testStorage('happyenglish-practice-vocab-test-answers');

const isChoice = (value: unknown): value is number | null =>
  value === null || (Number.isInteger(value) && Number(value) >= 0);

function storedTest(testId: number): Record<string, unknown> {
  const stored = storage.read(testId);
  return isRecord(stored) ? stored : {};
}

/** The saved answers of `testId` that still fit its questions. */
export function restoreAnswers(
  testId: number,
  questions: readonly VocabTestQuestion[],
): VocabTestAnswers {
  const stored = storedTest(testId);
  const answers: Record<number, number | null> = {};
  for (const question of questions) {
    const value = stored[String(question.id)];
    if (isChoice(value) && (value ?? 0) < question.options.length) answers[question.id] = value;
  }
  return answers;
}

/** How many answers are saved for `testId`. */
export function savedAnswerCount(testId: number): number {
  return Object.values(storedTest(testId)).filter(isChoice).length;
}

export function saveAnswers(testId: number, answers: VocabTestAnswers): void {
  storage.write(testId, answers);
}

/** Drops the saved answers of a test that is finished or started over. */
export function forgetAnswers(testId: number): void {
  storage.forget(testId);
}

/** Position of the first question without an answer; -1 when every question has one. */
export function firstUnanswered(
  questions: readonly VocabTestQuestion[],
  answers: VocabTestAnswers,
): number {
  return questions.findIndex((question) => answers[question.id] === undefined);
}

export function answeredCount(
  questions: readonly VocabTestQuestion[],
  answers: VocabTestAnswers,
): number {
  return questions.filter((question) => answers[question.id] !== undefined).length;
}

/** Every question in order with its answer, as `POST /vocab-tests/:id/finish` takes them. */
export function answerList(
  questions: readonly VocabTestQuestion[],
  answers: VocabTestAnswers,
): VocabTestAnswer[] {
  return questions.map((question) => ({
    questionId: question.id,
    optionIndex: answers[question.id] ?? null,
  }));
}
