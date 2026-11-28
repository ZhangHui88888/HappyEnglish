import type { WordOutcome, WordStepMode } from '../../../src/models/practice';
import { PRACTICE_LIMITS, WORD_STEP_MODES } from '../../../src/constants/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import { localDateParam, requiredString } from '../../http-helpers';
import {
  clampedNumber,
  invalid,
  isAbsent,
  oneOf,
  plainObject,
  requiredBoolean,
} from './session-input';

/** One validated `AttemptInput`; absent optional values are null (as stored). */
export interface AttemptRecord {
  clientId: string;
  wordKey: string;
  mode: WordStepMode;
  isCorrect: boolean;
  isFirstTry: boolean;
  wordOutcome: WordOutcome | null;
  answer: string | null;
  responseMs: number | null;
}

export interface AttemptBatch {
  localDate: string;
  attempts: AttemptRecord[];
}

const WORD_OUTCOMES: readonly WordOutcome[] = ['correct', 'wrong'];
const MAX_CLIENT_ID_LENGTH = 100;
const MAX_WORD_KEY_LENGTH = 200;
const MAX_RESPONSE_MS = PRACTICE_LIMITS.responseMs;

/** The typed answer cut to the stored length, counted in characters (code points). */
function answerOf(value: unknown, field: string): string | null {
  if (isAbsent(value)) return null;
  if (typeof value !== 'string') throw invalid(`${field} 必须是字符串`);
  const limit = PRACTICE_LIMITS.answerLength;
  return value.length > limit ? Array.from(value).slice(0, limit).join('') : value;
}

/**
 * The outcome sits on a first try and agrees with it (SPEC 6.7: the first wrong first try, or
 * the first try of the last step when every step was right).
 */
function outcomeOf(
  item: Record<string, unknown>,
  field: string,
  isCorrect: boolean,
  isFirstTry: boolean,
): WordOutcome | null {
  if (isAbsent(item.wordOutcome)) return null;
  const outcome = oneOf(item.wordOutcome, WORD_OUTCOMES, `${field}.wordOutcome`);
  if (!isFirstTry || (outcome === 'correct') !== isCorrect) {
    throw invalid(`${field}.wordOutcome 与作答结果不一致`);
  }
  return outcome;
}

function parseAttempt(value: unknown, field: string): AttemptRecord {
  const item = plainObject(value, field);
  const isCorrect = requiredBoolean(item.isCorrect, `${field}.isCorrect`);
  const isFirstTry = requiredBoolean(item.isFirstTry, `${field}.isFirstTry`);
  return {
    clientId: requiredString(item.clientId, `${field}.clientId`, MAX_CLIENT_ID_LENGTH),
    wordKey: toWordKey(requiredString(item.wordKey, `${field}.wordKey`, MAX_WORD_KEY_LENGTH)),
    mode: oneOf(item.mode, WORD_STEP_MODES, `${field}.mode`),
    isCorrect,
    isFirstTry,
    wordOutcome: outcomeOf(item, field, isCorrect, isFirstTry),
    answer: answerOf(item.answer, `${field}.answer`),
    responseMs: clampedNumber(item.responseMs, `${field}.responseMs`, MAX_RESPONSE_MS) ?? null,
  };
}

/** Validates an `AttemptBatchInput`: a real local date and 1–50 attempts. */
export function parseAttemptBatch(body: Record<string, unknown>): AttemptBatch {
  const localDate = localDateParam(body.localDate, 'localDate');
  const items = body.attempts;
  const max = PRACTICE_LIMITS.attemptBatch;
  if (!Array.isArray(items) || items.length === 0 || items.length > max) {
    throw invalid(`attempts 必须是 1 到 ${max} 条作答记录`);
  }
  return {
    localDate,
    attempts: items.map((item, index) => parseAttempt(item, `attempts[${index}]`)),
  };
}
