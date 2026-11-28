import { ApiError } from 'src/services/api-client';

/**
 * Every key of the i18n module `practice.apiErrors`: the error codes of the practice API
 * (API.md) plus the two client-side codes `network` and `unknown`.
 */
export const PRACTICE_ERROR_CODES: readonly string[] = [
  'validation_failed',
  'no_words',
  'too_many_words',
  'text_too_long',
  'chapter_not_translated',
  'book_not_found',
  'chapter_not_found',
  'session_not_found',
  'word_not_found',
  'material_not_found',
  'sentence_not_found',
  'task_not_found',
  'test_not_found',
  'story_not_found',
  'builtin_readonly',
  'dictionary_empty',
  'no_words_available',
  'all_mastered',
  'review_limit_reached',
  'material_changed',
  'plan_exists',
  'test_already_finished',
  'conflict',
  'internal_error',
  'not_implemented',
  'tts_unavailable',
  'network',
  'unknown',
];

/**
 * The i18n key describing a failed practice request. Always an existing key: an `ApiError`
 * with a known code maps to `practice.apiErrors.<code>`, anything else to `…unknown`.
 */
export function practiceErrorKey(error: unknown): string {
  const code =
    error instanceof ApiError && PRACTICE_ERROR_CODES.includes(error.code) ? error.code : 'unknown';
  return `practice.apiErrors.${code}`;
}
