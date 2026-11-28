import { PRACTICE_LIMITS } from 'src/constants/practice';

/** Why a material title cannot be saved. The server trims titles, so the rules do too. */
export type TitleProblem = 'required' | 'tooLong';

/** Why a pasted text cannot become a material. */
export type TextProblem = 'required' | 'tooLong' | 'notEnglish';

const ENGLISH_LETTER = /[A-Za-z]/;

export function titleProblem(title: string): TitleProblem | undefined {
  const trimmed = title.trim();
  if (trimmed === '') return 'required';
  return trimmed.length > PRACTICE_LIMITS.materialTitleLength ? 'tooLong' : undefined;
}

/** Length the server checks against `PRACTICE_LIMITS.materialTextLength`. */
export function textLength(text: string): number {
  return text.trim().length;
}

/** The server splits English sentences only; a text without a Latin letter yields none. */
export function textProblem(text: string): TextProblem | undefined {
  const length = textLength(text);
  if (length === 0) return 'required';
  if (length > PRACTICE_LIMITS.materialTextLength) return 'tooLong';
  return ENGLISH_LETTER.test(text) ? undefined : 'notEnglish';
}
