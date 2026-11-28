import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * Width in whole pixels of an element, kept up to date with a `ResizeObserver`. Until the element
 * is laid out, and where there is no observer (tests), the width is `fallback`.
 */
export function useElementWidth(target: Ref<HTMLElement | null>, fallback: number): Ref<number> {
  const width = ref(fallback);
  let observer: ResizeObserver | undefined;

  const accept = (measured: number | undefined): void => {
    if (measured !== undefined && measured > 0) width.value = Math.round(measured);
  };

  onMounted(() => {
    const element = target.value;
    if (!element) return;
    accept(element.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    observer = new ResizeObserver((entries) => accept(entries[0]?.contentRect.width));
    observer.observe(element);
  });
  onBeforeUnmount(() => observer?.disconnect());

  return width;
}
