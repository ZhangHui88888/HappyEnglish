/**
 * Plan generator (SPEC 6.16): form validation, the preview of what the server will schedule and
 * the `PlanGenerateInput` it receives.
 */
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { WordBookChapter, WordBookSummary } from 'src/models/practice';
import type { PlanGenerateInput } from 'src/models/practice-plan';
import { addDays, daysBetween } from 'src/utils/practice-dates';
import { isLocalDate } from './plan-task-form';

export type PlanPaceKind = 'chapters' | 'target';

export interface PlanGeneratorForm {
  bookId: number | undefined;
  /** Chapter position to start at; `null` = the first chapter that was not practised yet. */
  fromPosition: number | null;
  startDate: string;
  pace: PlanPaceKind;
  chaptersPerDay: number;
  targetDate: string;
  withReview: boolean;
}

export type GeneratorField = 'book' | 'startDate' | 'pace';
export type GeneratorError = 'bookRequired' | 'dateInvalid' | 'chaptersPerDay' | 'targetAfterStart';
export type GeneratorErrors = Partial<Record<GeneratorField, GeneratorError>>;

export interface PlanPreview {
  firstPosition: number;
  lastPosition: number;
  chapterCount: number;
  chaptersPerDay: number;
  days: number;
  lastDate: string;
}

/** Days a new plan aims at by default in the target-date mode (start day included). */
const DEFAULT_TARGET_DAYS = 30;
const NO_ERRORS: GeneratorErrors = {};

export function blankGeneratorForm(startDate: string): PlanGeneratorForm {
  return {
    bookId: undefined,
    fromPosition: null,
    startDate,
    pace: 'chapters',
    chaptersPerDay: PRACTICE_LIMITS.planChaptersPerDay.min,
    targetDate: addDays(startDate, DEFAULT_TARGET_DAYS - 1),
    withReview: false,
  };
}

/** Books of the library (and custom books) first, otherwise in the server's order. */
export function generatorBooks(books: readonly WordBookSummary[]): WordBookSummary[] {
  const inLibrary = (book: WordBookSummary): number =>
    book.inLibrary || book.kind === 'custom' ? 0 : 1;
  return [...books].sort((left, right) => inLibrary(left) - inLibrary(right));
}

function paceErrors(form: PlanGeneratorForm): GeneratorErrors {
  if (form.pace === 'chapters') {
    const { min, max } = PRACTICE_LIMITS.planChaptersPerDay;
    const perDay = form.chaptersPerDay;
    return Number.isInteger(perDay) && perDay >= min && perDay <= max
      ? NO_ERRORS
      : { pace: 'chaptersPerDay' };
  }
  if (!isLocalDate(form.targetDate)) return { pace: 'dateInvalid' };
  return form.targetDate > form.startDate ? NO_ERRORS : { pace: 'targetAfterStart' };
}

/** One error per field; an empty object when the plan can be generated. */
export function validateGeneratorForm(form: PlanGeneratorForm): GeneratorErrors {
  const bookErrors: GeneratorErrors = form.bookId === undefined ? { book: 'bookRequired' } : {};
  const dateErrors: GeneratorErrors = isLocalDate(form.startDate)
    ? paceErrors(form)
    : { startDate: 'dateInvalid' };
  return { ...bookErrors, ...dateErrors };
}

/**
 * What the server will schedule for a valid form: from `fromPosition`, or else from the first
 * chapter without a completed regular session (`completed`, the server's own rule), to the last
 * chapter. `undefined` when nothing is left to plan.
 */
export function previewPlan(
  chapters: readonly Pick<WordBookChapter, 'position' | 'completed'>[],
  form: PlanGeneratorForm,
): PlanPreview | undefined {
  const ordered = [...chapters].sort((left, right) => left.position - right.position);
  const start =
    form.fromPosition ?? ordered.find((chapter) => chapter.completed !== true)?.position;
  const positions =
    start === undefined
      ? []
      : ordered.filter((chapter) => chapter.position >= start).map((chapter) => chapter.position);
  const first = positions[0];
  const last = positions[positions.length - 1];
  if (first === undefined || last === undefined) return undefined;
  const chaptersPerDay =
    form.pace === 'chapters'
      ? form.chaptersPerDay
      : Math.max(
          1,
          Math.ceil(positions.length / (daysBetween(form.startDate, form.targetDate) + 1)),
        );
  const days = Math.ceil(positions.length / chaptersPerDay);
  return {
    firstPosition: first,
    lastPosition: last,
    chapterCount: positions.length,
    chaptersPerDay,
    days,
    lastDate: addDays(form.startDate, days - 1),
  };
}

/** `build(name)`, cut to `maxLength` characters by shortening `name` (ending in "…") when needed. */
export function fitTitle(build: (name: string) => string, name: string, maxLength: number): string {
  const full = build(name);
  const excess = full.length - maxLength;
  if (excess <= 0) return full;
  const shortened = build(`${name.slice(0, Math.max(0, name.length - excess - 1))}…`);
  return shortened.slice(0, maxLength);
}

/** The request for a valid form; the titles are localised by the caller. */
export function generateInput(
  bookId: number,
  form: PlanGeneratorForm,
  titles: { title: string; reviewTitle: string },
  replace: boolean,
): PlanGenerateInput {
  return {
    bookId,
    startDate: form.startDate,
    ...(form.pace === 'chapters'
      ? { chaptersPerDay: form.chaptersPerDay }
      : { targetDate: form.targetDate }),
    ...(form.fromPosition === null ? {} : { fromChapterPosition: form.fromPosition }),
    title: titles.title,
    ...(form.withReview ? { reviewTitle: titles.reviewTitle } : {}),
    ...(replace ? { replace: true } : {}),
  };
}
