/**
 * Where the keyboard focus goes when an overlay of the word session closes or a control that
 * had it disappears: to the answer input when the step has one, else back to what had the
 * focus before (a toolbar button), never to the page body.
 */
import { nextTick, watch, type Ref } from 'vue';

export interface FocusReturn {
  /** Focuses the answer input, or the remembered element, after the next render. */
  returnFocus: () => void;
}

export function useFocusReturn(
  answerInput: Readonly<Ref<HTMLElement | null>>,
  overlays: ReadonlyArray<Readonly<Ref<boolean>>>,
): FocusReturn {
  let before: HTMLElement | null = null;

  function returnFocus(): void {
    void nextTick(() => {
      const fallback = before?.isConnected ? before : null;
      (answerInput.value ?? fallback)?.focus({ preventScroll: true });
    });
  }

  for (const open of overlays) {
    watch(open, (isOpen) => {
      if (!isOpen) {
        returnFocus();
        return;
      }
      const focused = document.activeElement;
      before = focused instanceof HTMLElement && focused !== document.body ? focused : null;
    });
  }

  return { returnFocus };
}
