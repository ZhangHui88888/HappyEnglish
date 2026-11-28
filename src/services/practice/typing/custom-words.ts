/**
 * The learner's own typing words: the text of the box on the Typing view, kept in
 * sessionStorage (this tab only) so the session view can read it after navigating.
 */
import { toTypeableText } from './typing-text';

export const CUSTOM_TYPING_STORAGE_KEY = 'happyenglish-practice-typing-custom';

/** A TAB or the first CJK character starts a line's meaning, which is not typed. */
const MEANING_START =
  /[\t\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303F\uFF00-\uFFEF]/u;

/** One entry per non-empty line: its English part, typeable (see `toTypeableText`). */
export function customTypingEntries(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const meaningAt = line.search(MEANING_START);
      return toTypeableText(meaningAt >= 0 ? line.slice(0, meaningAt) : line);
    })
    .filter((entry) => entry !== '');
}

export function readCustomTypingText(): string {
  try {
    return window.sessionStorage.getItem(CUSTOM_TYPING_STORAGE_KEY) ?? '';
  } catch {
    // Storage is blocked (privacy settings): the box simply starts empty.
    return '';
  }
}

/** Stores the box's text; `false` when the browser refused (blocked or full storage). */
export function writeCustomTypingText(text: string): boolean {
  try {
    if (text === '') window.sessionStorage.removeItem(CUSTOM_TYPING_STORAGE_KEY);
    else window.sessionStorage.setItem(CUSTOM_TYPING_STORAGE_KEY, text);
    return true;
  } catch {
    // The session view then finds no custom words and says so.
    return false;
  }
}
