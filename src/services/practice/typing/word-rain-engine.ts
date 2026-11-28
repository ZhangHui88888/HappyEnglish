/**
 * "Word rain", the typing game, as pure functions over an immutable state driven by a frame
 * clock (`tickRain` with the milliseconds since the last frame). Words fall in lanes; the
 * first letter typed locks onto the lowest word starting with it, its remaining letters clear
 * it; a word reaching the ground costs a life. Numbers live in `word-rain-rules.ts`.
 */
import { drawFromDeck, shuffledDeck } from './word-rain-deck';
import {
  clampLanes,
  fallDurationMs,
  maxWordsOnScreen,
  nextRandom,
  RAIN_RULES,
  rainLevel,
  spawnIntervalMs,
  wordPoints,
} from './word-rain-rules';
import type { RainEvent, RainSettings, RainState, RainUpdate, RainWord } from './word-rain-types';

const unchanged = (state: RainState): RainUpdate => ({ state, events: [] });
const sameLetter = (typed: string, expected: string | undefined): boolean =>
  expected !== undefined && typed.toLowerCase() === expected.toLowerCase();

export function createRain(pool: readonly string[], settings: RainSettings): RainState {
  return {
    settings: { ...settings, lanes: clampLanes(settings.lanes) },
    pool,
    ...shuffledDeck(pool.length, settings.seed),
    words: [],
    targetId: null,
    nextId: 1,
    untilSpawnMs: 0,
    elapsedMs: 0,
    score: 0,
    combo: 0,
    lives: RAIN_RULES.lives,
    cleared: 0,
    missed: 0,
    keystrokes: 0,
    errors: 0,
    correctCharacters: 0,
    over: pool.length === 0,
  };
}

/** Lanes whose newest word has left the top area. */
function freeLanes(state: RainState): number[] {
  const blocked = new Set(
    state.words.filter((word) => word.progress < RAIN_RULES.laneClearance).map((word) => word.lane),
  );
  return Array.from({ length: state.settings.lanes }, (_unused, lane) => lane).filter(
    (lane) => !blocked.has(lane),
  );
}

function spawn(state: RainState): RainState {
  const level = rainLevel(state.cleared);
  const lanes = freeLanes(state);
  const full = state.words.length >= maxWordsOnScreen(level, state.settings.lanes);
  if (full || lanes.length === 0) return { ...state, untilSpawnMs: RAIN_RULES.spawnRetryMs };
  const draw = nextRandom(state.random);
  const lane = lanes[Math.floor(draw.value * lanes.length)] ?? 0;
  const onScreen = state.words.map((word) => word.text);
  const deck = { order: state.order, cursor: state.cursor, random: draw.state };
  const drawn = drawFromDeck(state.pool, onScreen, deck);
  return {
    ...state,
    ...drawn.deck,
    words: [...state.words, { id: state.nextId, text: drawn.word, lane, progress: 0, typed: 0 }],
    nextId: state.nextId + 1,
    untilSpawnMs: spawnIntervalMs(level, state.settings.slowMotion),
  };
}

/** Moves every word down; words on the ground are removed and cost a life each. */
function fall(state: RainState, step: number): RainUpdate {
  const delta = step / fallDurationMs(rainLevel(state.cleared), state.settings.slowMotion);
  const moved = state.words.map((word) => ({ ...word, progress: word.progress + delta }));
  const landed = moved.filter((word) => word.progress >= 1);
  const timed: RainState = { ...state, words: moved, elapsedMs: state.elapsedMs + step };
  if (landed.length === 0) return unchanged(timed);
  const lives = Math.max(0, state.lives - landed.length);
  const next: RainState = {
    ...timed,
    words: moved.filter((word) => word.progress < 1),
    lives,
    combo: 0,
    missed: state.missed + landed.length,
    targetId: landed.some((word) => word.id === state.targetId) ? null : state.targetId,
    over: lives === 0,
  };
  const events = landed.map((): RainEvent => 'miss');
  return { state: next, events: next.over ? [...events, 'over'] : events };
}

/** Advances the game by `stepMs` (capped at `RAIN_RULES.maxStepMs`). */
export function tickRain(state: RainState, stepMs: number): RainUpdate {
  if (state.over) return unchanged(state);
  const step = Math.min(Math.max(stepMs, 0), RAIN_RULES.maxStepMs);
  const fallen = fall(state, step);
  if (fallen.state.over) return fallen;
  const timed = { ...fallen.state, untilSpawnMs: fallen.state.untilSpawnMs - step };
  return { state: timed.untilSpawnMs > 0 ? timed : spawn(timed), events: fallen.events };
}

/** The lowest falling word that starts with `character`. */
function lowestStartingWith(words: readonly RainWord[], character: string): RainWord | undefined {
  let lowest: RainWord | undefined;
  for (const word of words) {
    if (!sameLetter(character, word.text[0])) continue;
    if (!lowest || word.progress > lowest.progress) lowest = word;
  }
  return lowest;
}

function clearWord(state: RainState, target: RainWord): RainUpdate {
  const cleared = state.cleared + 1;
  const next: RainState = {
    ...state,
    words: state.words.filter((word) => word.id !== target.id),
    targetId: null,
    cleared,
    combo: state.combo + 1,
    score: state.score + wordPoints(target.text, state.combo),
  };
  const levelUp = rainLevel(cleared) > rainLevel(state.cleared);
  return { state: next, events: levelUp ? ['clear', 'levelUp'] : ['clear'] };
}

function withTyped(
  state: RainState,
  id: number,
  typed: number,
  targetId: number | null,
): RainState {
  const words = state.words.map((word) => (word.id === id ? { ...word, typed } : word));
  return { ...state, words, targetId };
}

/**
 * One typed character (case-insensitive). Without a locked word it locks onto the lowest word
 * starting with it; a character that fits no word is an error and breaks the combo. A space only
 * counts inside a locked entry that continues with one ("take off"); anywhere else it is the
 * habit of typing words apart and is ignored.
 */
export function typeRain(state: RainState, character: string): RainUpdate {
  if (state.over || character.length !== 1) return unchanged(state);
  const locked = state.words.find((word) => word.id === state.targetId);
  if (character === ' ' && locked?.text[locked.typed] !== ' ') return unchanged(state);
  const counted: RainState = { ...state, keystrokes: state.keystrokes + 1 };
  const target = locked ?? lowestStartingWith(state.words, character);
  if (!target || !sameLetter(character, target.text[target.typed])) {
    return { state: { ...counted, errors: counted.errors + 1, combo: 0 }, events: ['wrong'] };
  }
  const scored = { ...counted, correctCharacters: counted.correctCharacters + 1 };
  const typed = target.typed + 1;
  if (typed >= target.text.length) return clearWord(scored, target);
  return { state: withTyped(scored, target.id, typed, target.id), events: ['hit'] };
}

/** Takes the last letter of the locked word back; at zero letters the word is released. */
export function backspaceRain(state: RainState): RainUpdate {
  const target = state.words.find((word) => word.id === state.targetId);
  if (state.over || !target) return unchanged(state);
  const typed = target.typed - 1;
  return { state: withTyped(state, target.id, typed, typed > 0 ? target.id : null), events: [] };
}

/** Ctrl+Backspace: drops the locked word's letters and releases it. */
export function releaseTarget(state: RainState): RainUpdate {
  if (state.over || state.targetId === null) return unchanged(state);
  return { state: withTyped(state, state.targetId, 0, null), events: [] };
}

/** Ends the game now (the learner quit). */
export function endRain(state: RainState): RainState {
  return state.over ? state : { ...state, over: true };
}

/** Words that appeared so far: cleared, lost and still falling. */
export function spawnedWords(state: RainState): number {
  return state.cleared + state.missed + state.words.length;
}
