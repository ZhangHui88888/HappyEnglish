/**
 * 词汇量测试接口的入参校验；失败一律 HttpError(400, 'validation_failed')。
 */
import type { VocabTestAnswer, VocabTestKind } from '../../../src/models/practice-plan';
import { HttpError, intInRange, localDateParam, requiredInt } from '../../http-helpers';
import { VOCAB_TEST_OPTION_COUNT } from './vocab-test-questions';

const VOCAB_TEST_KINDS: readonly VocabTestKind[] = ['listening', 'reading'];
/** 一次交卷最多的作答条数（60 题，留足重复提交的余地）。 */
const MAX_ANSWERS = 500;
const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 100;
/** `?unfinished=` 的取值；用 Map 免得 `constructor` 之类的原型键混进来。 */
const FLAG_VALUES = new Map([
  ['', false],
  ['0', false],
  ['1', true],
]);

export interface VocabTestStartInput {
  kind: VocabTestKind;
  localDate: string;
}

export interface VocabTestListQuery {
  limit: number;
  unfinished: boolean;
  /** Only tests of this kind; null lists both kinds. */
  kind: VocabTestKind | null;
}

function invalid(message: string): HttpError {
  return new HttpError(400, 'validation_failed', message);
}

function isVocabTestKind(value: unknown): value is VocabTestKind {
  return VOCAB_TEST_KINDS.some((kind) => kind === value);
}

/** POST /vocab-tests 的请求体 `{ kind, localDate }`。 */
export function parseStartInput(body: Record<string, unknown>): VocabTestStartInput {
  if (!isVocabTestKind(body.kind)) throw invalid('kind 必须是 listening 或 reading');
  return { kind: body.kind, localDate: localDateParam(body.localDate, 'localDate') };
}

/** 一条作答：questionId 是整数；optionIndex 是 0 … 3 的整数，null（或缺省）表示“不认识”。 */
function parseAnswer(value: unknown, index: number): VocabTestAnswer {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(`answers[${index}] 必须是对象`);
  }
  const { questionId, optionIndex } = value as Record<string, unknown>;
  const field = `answers[${index}]`;
  return {
    questionId: requiredInt(questionId, `${field}.questionId`),
    optionIndex:
      optionIndex === undefined || optionIndex === null
        ? null
        : intInRange(optionIndex, `${field}.optionIndex`, 0, VOCAB_TEST_OPTION_COUNT - 1),
  };
}

/** POST /vocab-tests/:id/finish 的请求体 `{ answers }`；题号是否属于本次测试由判分决定。 */
export function parseFinishAnswers(body: Record<string, unknown>): VocabTestAnswer[] {
  const { answers } = body;
  if (!Array.isArray(answers)) throw invalid('answers 必须是数组');
  if (answers.length > MAX_ANSWERS) throw invalid(`answers 不能超过 ${MAX_ANSWERS} 项`);
  return answers.map((answer: unknown, index) => parseAnswer(answer, index));
}

/** `?kind=listening|reading`；缺省（或空串）表示两种都列。 */
function kindParam(value: string | null): VocabTestKind | null {
  if (value === null || value === '') return null;
  if (!isVocabTestKind(value)) throw invalid('kind 只能是 listening 或 reading');
  return value;
}

/** GET /vocab-tests 的 `?limit=`（1 … 100，默认 20）、`?unfinished=1` 与 `?kind=`。 */
export function parseListQuery(url: URL): VocabTestListQuery {
  const limit = intInRange(
    url.searchParams.get('limit'),
    'limit',
    1,
    MAX_LIST_LIMIT,
    DEFAULT_LIST_LIMIT,
  );
  const unfinished = FLAG_VALUES.get(url.searchParams.get('unfinished') ?? '');
  if (unfinished === undefined) throw invalid('unfinished 只能是 0 或 1');
  return { limit, unfinished, kind: kindParam(url.searchParams.get('kind')) };
}

/** 路径里的测试 id。 */
export function testIdParam(params: readonly string[]): number {
  return requiredInt(params[0], 'id');
}
