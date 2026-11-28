import type { LocationQuery } from 'vue-router';
import type { ExamplesTarget } from './examples-chapter';
import { splitWordInput } from './story-words';

/** What the URL of the stories view asks for (SPEC §7). */
export interface StoriesQuery {
  /** `?words=a,b,c`: the words a new story starts with. */
  words: string[];
  /** `?examples=<bookId>:<chapterId>`: the chapter the example-sentence section opens with. */
  examples?: ExamplesTarget;
}

const EXAMPLES_TARGET = /^(\d{1,15}):(\d{1,15})$/;

function queryValues(value: LocationQuery[string] | undefined): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values.filter((item): item is string => typeof item === 'string');
}

/** Reads `words` and `examples`; anything malformed is ignored. */
export function parseStoriesQuery(query: LocationQuery): StoriesQuery {
  const words = queryValues(query.words).flatMap(splitWordInput);
  const match = EXAMPLES_TARGET.exec(queryValues(query.examples)[0] ?? '');
  if (!match) return { words };
  return { words, examples: { bookId: Number(match[1]), chapterId: Number(match[2]) } };
}

/** The query that brings back `words` and the example-sentence `target` (both optional). */
export function storiesQueryOf(
  words: readonly string[],
  target: ExamplesTarget | undefined,
): Record<string, string> {
  return {
    ...(words.length > 0 ? { words: words.join(',') } : {}),
    ...(target ? { examples: `${String(target.bookId)}:${String(target.chapterId)}` } : {}),
  };
}

/** Whether the URL's `words` and `examples` already say what `query` says. */
export function matchesStoriesQuery(
  query: Record<string, string>,
  current: LocationQuery,
): boolean {
  const first = (key: string): string | undefined => queryValues(current[key])[0];
  return first('words') === query.words && first('examples') === query.examples;
}
