/**
 * Example sentences for the words of a running session that have none (SPEC 6.5): harvested
 * from the translated novels in the background, merged into the engine as they arrive.
 */
import { getCurrentScope } from 'vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { PracticeApi } from 'src/services/practice-api';
import { withExamples } from 'src/services/practice/sessions/word-session-state';
import type { WordSessionCore } from './word-session-core';

function chunks<T>(items: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    groups.push(items.slice(start, start + size));
  }
  return groups;
}

/**
 * One request at a time, chunks of `PRACTICE_LIMITS.harvestWordKeys`; stops when the run's
 * scope ends. Only dictionary words can be harvested. Failures just leave fewer examples.
 */
export function harvestMissingExamples(core: WordSessionCore): void {
  const scope = getCurrentScope();
  const missing = core.engine.value.words
    .filter((word) => !word.example && word.entryId !== undefined)
    .map((word) => word.wordKey);
  void (async () => {
    for (const wordKeys of chunks(missing, PRACTICE_LIMITS.harvestWordKeys)) {
      if (scope && !scope.active) return;
      try {
        const { examples } = await PracticeApi.harvestExamples(wordKeys);
        core.engine.value = withExamples(core.engine.value, examples);
      } catch {
        // Best effort: the words simply keep no example sentence.
      }
    }
  })();
}
