/**
 * Order in which the game draws its words: the pool shuffled with the game's seeded random
 * generator, reshuffled when used up. A draw prefers a word whose first letter no falling word
 * starts with, so the first key of a word rarely has two candidates.
 */
import { shuffledIndices } from './word-rain-rules';

interface RainDeck {
  /** Pool indices in drawing order. */
  order: readonly number[];
  cursor: number;
  /** State of the random generator. */
  random: number;
}

const initialOf = (text: string): string => text.charAt(0).toLowerCase();

export function shuffledDeck(size: number, random: number): RainDeck {
  const shuffled = shuffledIndices(size, random);
  return { order: shuffled.order, cursor: 0, random: shuffled.state };
}

/** The next word of `pool` and the deck after drawing it. */
export function drawFromDeck(
  pool: readonly string[],
  onScreen: readonly string[],
  current: RainDeck,
): { word: string; deck: RainDeck } {
  const deck =
    current.cursor < current.order.length ? current : shuffledDeck(pool.length, current.random);
  const busy = new Set(onScreen.map(initialOf));
  const rest = deck.order.slice(deck.cursor);
  const offset = Math.max(
    0,
    rest.findIndex((index) => !busy.has(initialOf(pool[index] ?? ''))),
  );
  const chosen = rest[offset] ?? 0;
  const others = rest.filter((_index, position) => position !== offset);
  return {
    word: pool[chosen] ?? '',
    deck: {
      order: [...deck.order.slice(0, deck.cursor), chosen, ...others],
      cursor: deck.cursor + 1,
      random: deck.random,
    },
  };
}
