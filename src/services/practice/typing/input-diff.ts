/**
 * Reading typing from a hidden text input without keydown: after every `input` event the new
 * value is compared with the previous one. The input is reset to one space after each change,
 * so Backspace always has something to delete (mobile keyboards send no event for Backspace
 * in an empty field) and the caret can never wander into earlier text.
 */

/** What the capture input holds between two changes. */
export const CAPTURE_SENTINEL = ' ';

interface InputChange {
  /** Characters taken away at the end (Backspace, or a keyboard replacing a word). */
  removed: number;
  /** Characters added after that. */
  added: string;
}

/** The edit that turns `previous` into `next`: keep the common start, remove, then add. */
export function diffInput(previous: string, next: string): InputChange {
  const limit = Math.min(previous.length, next.length);
  let common = 0;
  while (common < limit && previous[common] === next[common]) common += 1;
  return { removed: previous.length - common, added: next.slice(common) };
}
