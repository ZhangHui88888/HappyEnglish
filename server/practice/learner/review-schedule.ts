import { createEmptyCard, fsrs, Rating, type Card, type CardInput } from 'ts-fsrs';

/** 答对且下次间隔达到 21 天，视为长期掌握。 */
const MASTERED_INTERVAL_DAYS = 21;
const CARD_NUMBER_FIELDS = ['stability', 'difficulty', 'scheduled_days', 'reps', 'lapses'] as const;
const CARD_STATES: ReadonlySet<unknown> = new Set([0, 1, 2, 3]);

// 固定参数：按“天”复习，不走分钟级学习步骤；不加随机抖动，结果可复现。
const scheduler = fsrs({ enable_short_term: false, enable_fuzz: false });

function isDateLike(value: unknown): boolean {
  return (
    (typeof value === 'string' || value instanceof Date) && !Number.isNaN(new Date(value).getTime())
  );
}

function isOptionalDate(value: unknown): boolean {
  return value === undefined || value === null || isDateLike(value);
}

/** 数据库里读回的卡片（JSON：日期是 ISO 字符串）或上一次返回的卡片对象。 */
function isStoredCard(value: unknown): value is CardInput {
  if (typeof value !== 'object' || value === null) return false;
  const card = value as Record<string, unknown>;
  return (
    isDateLike(card.due) &&
    isOptionalDate(card.last_review) &&
    CARD_STATES.has(card.state) &&
    CARD_NUMBER_FIELDS.every((field) => Number.isFinite(card[field]))
  );
}

function storedCardOrNew(stored: unknown, now: Date): Card | CardInput {
  if (isStoredCard(stored)) return stored;
  if (stored !== undefined && stored !== null) {
    // 不让一条坏数据卡死整批答题记录；留下日志，方便发现卡片存取出了问题。
    console.warn('[practice-review] review_card 不是合法的复习卡片，已按新卡重新排期');
  }
  return createEmptyCard(now);
}

/**
 * 记一次复习结果并排出下次复习时间：答对按 Good、答错按 Again。
 * `stored` 是 learner_words.review_card 读回的值；为空或不是合法卡片时从一张新卡开始。
 * 返回的 `card` 用 JSON.stringify 存回，下次原样传入。
 */
export function scheduleReview(
  stored: unknown,
  isCorrect: boolean,
  now: Date,
): { card: unknown; dueAt: Date; intervalDays: number; mastered: boolean } {
  const current = storedCardOrNew(stored, now);
  const { card } = scheduler.next(current, now, isCorrect ? Rating.Good : Rating.Again);
  return {
    card,
    dueAt: card.due,
    intervalDays: card.scheduled_days,
    mastered: isCorrect && card.scheduled_days >= MASTERED_INTERVAL_DAYS,
  };
}

/** 一张还没复习过的新卡，`now` 时刻即到期（生词加入复习时用）。 */
export function newReviewCard(now: Date): { card: unknown; dueAt: Date } {
  const card = createEmptyCard(now);
  return { card, dueAt: card.due };
}
