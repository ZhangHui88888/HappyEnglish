<script setup lang="ts">
/** The choices inside a picker popover; the current one is marked and cannot be picked again. */
export interface PickerItem {
  id: number | string;
  label: string;
  /** Secondary text, e.g. the chapter's size. */
  hint?: string | undefined;
  current: boolean;
  disabled: boolean;
}

defineProps<{ items: readonly PickerItem[]; label: string }>();
const emit = defineEmits<{ select: [id: number | string] }>();
</script>

<template>
  <ul class="word-picker-list" :aria-label="label">
    <li v-for="item in items" :key="item.id">
      <button
        type="button"
        class="word-picker-list__item"
        :class="{ 'word-picker-list__item--current': item.current }"
        :aria-current="item.current ? 'true' : undefined"
        :disabled="item.disabled || item.current"
        @click="emit('select', item.id)"
      >
        <i
          class="pi word-picker-list__mark"
          :class="item.current ? 'pi-check' : 'pi-angle-right'"
          aria-hidden="true"
        />
        <span class="word-picker-list__label">{{ item.label }}</span>
        <span v-if="item.hint" class="word-picker-list__hint">{{ item.hint }}</span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.word-picker-list {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 13rem;
  max-height: min(60vh, 26rem);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.word-picker-list__item {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  padding: 0.5rem 0.65rem;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: rgb(var(--ui-ink));
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.word-picker-list__item:hover:not(:disabled) {
  background: var(--white-opacity-8);
}

.word-picker-list__item:disabled {
  cursor: default;
  opacity: 0.55;
}

.word-picker-list__item--current:disabled {
  color: var(--ui-accent);
  opacity: 1;
}

.word-picker-list__mark {
  width: 1rem;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.word-picker-list__label {
  flex: 1 1 auto;
}

.word-picker-list__hint {
  color: var(--ui-muted);
  font-size: 0.8rem;
}
</style>
