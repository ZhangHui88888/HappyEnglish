<script setup lang="ts">
/** Segmented switch between the statistics periods; the selected one is `aria-pressed`. */
import { useI18n } from 'vue-i18n';
import { STATS_RANGES } from './stats-values';

const days = defineModel<number>({ required: true });

const { t } = useI18n();
</script>

<template>
  <div class="stats-range" role="group" :aria-label="t('practice.stats.range.label')">
    <button
      v-for="option in STATS_RANGES"
      :key="option"
      type="button"
      class="stats-range__option"
      :class="{ 'stats-range__option--selected': option === days }"
      :aria-pressed="option === days"
      @click="days = option"
    >
      {{ t('practice.common.units.days', { count: option }) }}
    </button>
  </div>
</template>

<style scoped>
/* The 3px inset keeps the focus ring of the options inside the rounded track. */
.stats-range {
  display: inline-flex;
  align-items: stretch;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-panel);
}

.stats-range__option {
  min-height: 2rem;
  padding: 0.3rem 0.8rem;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--ui-muted);
  font: inherit;
  font-size: 0.82rem;
  white-space: nowrap;
  cursor: pointer;
}

.stats-range__option:hover {
  color: rgb(var(--ui-ink));
  background: var(--white-opacity-6);
}

.stats-range__option:focus-visible {
  outline-offset: 1px;
}

.stats-range__option--selected,
.stats-range__option--selected:hover {
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: rgb(var(--ui-ink));
  font-weight: 600;
}
</style>
