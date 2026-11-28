/**
 * Normal typing mode as pure functions over an immutable state: characters are compared with
 * the text position by position, Backspace takes typed characters back, and every keystroke
 * that did not match counts as an error even when it is corrected later. The run ends when
 * the last position is typed (right or wrong) or when the learner finishes early.
 */
import { accuracyRatio, wordsPerMinute } from './typing-stats';

export interface TypingState {
  readonly text: string;
  readonly typed: string;
  /** Characters entered; corrections are not keystrokes. */
  readonly keystrokes: number;
  /** Keystrokes that did not match the text when they were made. */
  readonly errors: number;
  readonly finished: boolean;
}

type CharacterStatus = 'correct' | 'wrong' | 'current' | 'pending';

interface TypingStats {
  wpm: number;
  accuracy: number;
  /** Correctly typed characters (what the speed counts). */
  characters: number;
  errors: number;
  elapsedMs: number;
}

export function createTypingState(text: string): TypingState {
  return { text, typed: '', keystrokes: 0, errors: 0, finished: text === '' };
}

/** Types `characters` (already normalised) one by one; input past the end is ignored. */
export function typeCharacters(state: TypingState, characters: string): TypingState {
  if (state.finished || characters === '') return state;
  let { typed, keystrokes, errors } = state;
  for (const character of characters) {
    if (typed.length >= state.text.length) break;
    if (character !== state.text[typed.length]) errors += 1;
    typed += character;
    keystrokes += 1;
  }
  return { ...state, typed, keystrokes, errors, finished: typed.length >= state.text.length };
}

/** Backspace `count` times. */
export function deleteBackward(state: TypingState, count = 1): TypingState {
  if (state.finished || state.typed === '' || count <= 0) return state;
  return { ...state, typed: state.typed.slice(0, Math.max(0, state.typed.length - count)) };
}

/** Ctrl+Backspace: back to the start of the current word, or of the previous one after a space. */
export function deleteWordBackward(state: TypingState): TypingState {
  if (state.finished || state.typed === '') return state;
  const start = state.typed.trimEnd().lastIndexOf(' ') + 1;
  return { ...state, typed: state.typed.slice(0, start) };
}

export function finishTyping(state: TypingState): TypingState {
  return state.finished ? state : { ...state, finished: true };
}

export function characterStatus(state: TypingState, index: number): CharacterStatus {
  if (index < state.typed.length) {
    return state.typed[index] === state.text[index] ? 'correct' : 'wrong';
  }
  return index === state.typed.length && !state.finished ? 'current' : 'pending';
}

/** The character to type next; `undefined` once the run is over. */
export function nextCharacter(state: TypingState): string | undefined {
  return state.finished ? undefined : state.text[state.typed.length];
}

export function correctCharacters(state: TypingState): number {
  let count = 0;
  for (let index = 0; index < state.typed.length; index += 1) {
    if (state.typed[index] === state.text[index]) count += 1;
  }
  return count;
}

/** Share of the text typed (right or wrong), 0–1. */
export function typingProgress(state: TypingState): number {
  return state.text === '' ? 1 : state.typed.length / state.text.length;
}

/** Words of the text, and how many of them the typing has fully passed. */
export function wordCounts(state: TypingState): { total: number; done: number } {
  let start = 0;
  let done = 0;
  const words = state.text.split(' ').filter((word) => word !== '');
  for (const word of words) {
    const end = state.text.indexOf(word, start) + word.length;
    if (end <= state.typed.length) done += 1;
    start = end;
  }
  return { total: words.length, done };
}

export function typingStats(state: TypingState, elapsedMs: number): TypingStats {
  const characters = correctCharacters(state);
  return {
    wpm: wordsPerMinute(characters, elapsedMs),
    accuracy: accuracyRatio(state.keystrokes, state.errors),
    characters,
    errors: state.errors,
    elapsedMs,
  };
}
