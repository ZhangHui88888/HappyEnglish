import { computed, type WritableComputedRef } from 'vue';

/**
 * One field of a form object owned by a parent, usable with `v-model`: writing it sends only
 * the changed field (`patch`), which the owner merges into its current form. Two writes in one
 * tick (a picker that emits `update:bookId` and then `update:chapters`) therefore both survive,
 * which a whole-object `v-model` would not: the prop still holds the old object until the next
 * render.
 */
export function patchField<T extends object, K extends keyof T>(
  source: () => T,
  key: K,
  patch: (change: Partial<T>) => void,
): WritableComputedRef<T[K]> {
  return computed({
    get: () => source()[key],
    set: (value) => {
      const change: Partial<T> = {};
      change[key] = value;
      patch(change);
    },
  });
}
