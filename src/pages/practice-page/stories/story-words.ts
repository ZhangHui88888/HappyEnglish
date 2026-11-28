import { PRACTICE_LIMITS } from 'src/constants/practice';
import { toWordKey } from 'src/shared/practice-words';

/**
 * Target words of an AI story: what may be added (English words and short phrases in Latin
 * script, like the word books accept them) and how typed text becomes a list of words.
 */

/** Longest target word `POST /stories` stores. */
const STORY_WORD_MAX_LENGTH = PRACTICE_LIMITS.storyWordLength;
/** A Latin letter first, then Latin letters, digits, apostrophes, spaces, dots and hyphens. */
const STORY_WORD = /^\p{Script=Latin}[\p{Script=Latin}\p{N}' .-]*$/u;
/** Commas, semicolons and line breaks, also in their Chinese forms. */
const SEPARATORS = /[,;\n\r，；、]+/;

/** Learner lists words can be picked from: the mistake book or the saved words. */
export type StoryWordSource = 'errors' | 'favorites';

/** What happened to words offered to the list. */
export interface StoryWordsChange {
  words: string[];
  /** Pieces that are not English words, in input order. */
  rejected: string[];
  /** New valid words left out because the list was full. */
  overflow: number;
}

function normalizePiece(piece: string): string {
  return piece.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
}

function isStoryWord(word: string): boolean {
  return word.length <= STORY_WORD_MAX_LENGTH && STORY_WORD.test(word);
}

/** Pieces of typed or pasted text, split at commas, semicolons and line breaks. */
export function splitWordInput(text: string): string[] {
  return text
    .split(SEPARATORS)
    .map(normalizePiece)
    .filter((piece) => piece !== '');
}

/**
 * `current` plus the valid words of `incoming`: a word already listed (same word key) is
 * skipped, and the list stops growing at the most words a story can be written from.
 */
export function addStoryWords(
  current: readonly string[],
  incoming: readonly string[],
): StoryWordsChange {
  const words = [...current];
  const keys = new Set(words.map(toWordKey));
  const rejected: string[] = [];
  let overflow = 0;
  for (const word of incoming) {
    const key = toWordKey(word);
    if (!isStoryWord(word)) {
      rejected.push(word);
    } else if (!keys.has(key)) {
      if (words.length < PRACTICE_LIMITS.storyPromptWords.max) {
        words.push(word);
        keys.add(key);
      } else {
        overflow += 1;
      }
    }
  }
  return { words, rejected, overflow };
}
