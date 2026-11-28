import type { ExampleInput, PracticeWord } from 'src/models/practice';
import type {
  GeneratedPracticeExample,
  PracticeExampleRequest,
} from 'src/services/ai/tasks/practice-example-service';
import { toWordKey } from 'src/shared/practice-words';

/** How the words of a chapter go to the example-sentence AI and its answers to `PUT /examples`. */

/** `items` cut into consecutive batches of at most `size`. */
export function inBatches<T>(items: readonly T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    batches.push(items.slice(start, start + size));
  }
  return batches;
}

/** The word with its short meaning ("n. 苹果") so the example shows the meaning being learned. */
export function exampleRequest(word: PracticeWord): PracticeExampleRequest {
  const sense = word.shortDefinition;
  const meaning = sense ? `${sense.pos} ${sense.text}`.trim() : '';
  return meaning ? { word: word.headword, meaning } : { word: word.headword };
}

/** Generated examples as items of `PUT /examples` (source `ai`, keyed like the chapter words). */
export function exampleInputs(
  examples: readonly GeneratedPracticeExample[],
  batch: readonly PracticeWord[],
): ExampleInput[] {
  const keys = new Map(batch.map((word) => [toWordKey(word.headword), word.wordKey]));
  return examples.map(({ word, en, zh, match }) => ({
    wordKey: keys.get(toWordKey(word)) ?? toWordKey(word),
    en,
    zh,
    source: 'ai',
    match,
  }));
}
