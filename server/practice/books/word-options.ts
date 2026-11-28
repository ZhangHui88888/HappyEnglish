import type { WordOption, WordSense } from '../../../src/models/practice';
import { seededShuffle } from './seeded-random';

/** A word that can show up as a choice: its key and the short definition shown as the option. */
export interface OptionCandidate {
  wordKey: string;
  sense: WordSense;
}

const DISTRACTORS = 3;

function toOption(candidate: OptionCandidate): WordOption {
  return { wordKey: candidate.wordKey, pos: candidate.sense.pos, text: candidate.sense.text };
}

/**
 * The correct short definition plus three distractors, shuffled (SPEC 6.4). Distractors are taken
 * from the pools in the given priority order (each pool in a per-word deterministic order); never
 * the target word itself, never a text that is already among the options. `undefined` when fewer
 * than three distractors fit.
 */
export function pickOptions(
  target: OptionCandidate,
  pools: readonly (readonly OptionCandidate[])[],
  seed: string,
): WordOption[] | undefined {
  const usedKeys = new Set([target.wordKey]);
  const usedTexts = new Set([target.sense.text.trim()]);
  const chosen: OptionCandidate[] = [];
  for (const pool of pools) {
    for (const candidate of seededShuffle(pool, `${seed}:${target.wordKey}`)) {
      if (chosen.length === DISTRACTORS) break;
      const text = candidate.sense.text.trim();
      if (!text || usedKeys.has(candidate.wordKey) || usedTexts.has(text)) continue;
      usedKeys.add(candidate.wordKey);
      usedTexts.add(text);
      chosen.push(candidate);
    }
  }
  if (chosen.length < DISTRACTORS) return undefined;
  return seededShuffle([target, ...chosen], `${seed}:${target.wordKey}:order`).map(toOption);
}
