import type { DictionaryAccent } from 'src/models/learning';
import type { WordPronunciationMode } from 'src/stores/reader';

/** Resolve the selected automatic accent. The server generates the clicked surface form on demand. */
export function getAutomaticPronunciationAccent(mode: WordPronunciationMode): DictionaryAccent {
  return mode;
}
