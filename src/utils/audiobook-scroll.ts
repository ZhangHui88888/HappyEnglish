const ACTIVE_SENTENCE_SELECTOR = '.reading-sentence--spoken, .learning-sentence-active';

/**
 * Find the DOM node that represents the currently narrated cue.
 *
 * Preview mode wraps each sentence with `.reading-sentence--spoken`, while edit
 * mode paints the cue range with `.learning-sentence-active`. The paragraph is
 * returned as a fallback because a cue may be rendered before its sentence
 * highlight is committed to the DOM.
 */
export function findAudiobookScrollTarget(
  root: ParentNode,
  paragraphId: string,
): HTMLElement | null {
  const paragraphDomId = `paragraph-${paragraphId}`;
  const paragraph = Array.from(root.querySelectorAll<HTMLElement>('[id]')).find(
    (element) => element.id === paragraphDomId,
  );
  if (!paragraph) return null;
  return paragraph.querySelector<HTMLElement>(ACTIVE_SENTENCE_SELECTOR) ?? paragraph;
}
