<script setup lang="ts">
/** How many items the next drill has: a group of toggle buttons (10 / 20 / 30). */
import { useI18n } from 'vue-i18n';
import { DRILL_COUNTS } from 'src/services/practice/drills/drill-types';

const count = defineModel<number>({ required: true });

const { t } = useI18n();
</script>

<template>
  <div class="drill-count-picker" role="group" :aria-label="t('practice.drills.view.count')">
    <span class="drill-count-picker__label" aria-hidden="true">
      {{ t('practice.drills.view.count') }}
    </span>
    <span class="drill-count-picker__options">
      <button
        v-for="option in DRILL_COUNTS"
        :key="option"
        type="button"
        class="drill-count-picker__option"
        :aria-pressed="option === count"
        @click="count = option"
      >
        {{ option }}
      </button>
    </span>
  </div>
</template>

<style scoped>
.drill-count-picker {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.6rem;
}

.drill-count-picker__label {
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.drill-count-picker__options {
  display: inline-flex;
  gap: 0.15rem;
  padding: 0.2rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-panel);
}

.drill-count-picker__option {
  min-width: 2.75rem;
  padding: 0.3rem 0.75rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ui-muted);
  font: inherit;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background-color 160ms ease,
    color 160ms ease;
}

.drill-count-picker__option:hover {
  background: var(--white-opacity-6);
  color: rgb(var(--ui-ink));
}

.drill-count-picker__option[aria-pressed='true'] {
  background: var(--ui-button);
  color: var(--ui-button-text);
}

@media (prefers-reduced-motion: reduce) {
  .drill-count-picker__option {
    transition: none;
  }
}
</style>
