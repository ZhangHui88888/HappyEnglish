<script setup lang="ts">
/** The three comprehension cards of marking: got it (≥ 80 %) / fuzzy / lost, keys 1–3. */
import { useI18n } from 'vue-i18n';
import type { ComprehensionRating } from 'src/models/practice-listening';

defineProps<{
  /** The rating given to the sentence on screen, highlighted. */
  selected?: ComprehensionRating | undefined;
  disabled: boolean;
}>();

const emit = defineEmits<{ rate: [rating: ComprehensionRating] }>();

/** The digit keys of `marking.rate1`–`rate3` are fixed (SPEC 6.11). */
const CARDS: ReadonlyArray<{ rating: ComprehensionRating; key: string; icon: string }> = [
  { rating: 'understood', key: '1', icon: 'pi-check-circle' },
  { rating: 'fuzzy', key: '2', icon: 'pi-question-circle' },
  { rating: 'lost', key: '3', icon: 'pi-times-circle' },
];

const { t } = useI18n();
</script>

<template>
  <div
    class="listening-ratings"
    role="group"
    :aria-label="t('practice.listeningSession.marking.ratingGroup')"
  >
    <button
      v-for="card in CARDS"
      :key="card.rating"
      type="button"
      class="listening-ratings__card"
      :class="[
        `listening-ratings__card--${card.rating}`,
        { 'is-selected': selected === card.rating },
      ]"
      :aria-pressed="selected === card.rating"
      :aria-keyshortcuts="card.key"
      :disabled="disabled"
      @click="emit('rate', card.rating)"
    >
      <i class="pi listening-ratings__icon" :class="card.icon" aria-hidden="true" />
      <span class="listening-ratings__label">{{
        t(`practice.common.ratings.${card.rating}`)
      }}</span>
      <span class="listening-ratings__hint">
        {{ t(`practice.listeningSession.marking.hints.${card.rating}`) }}
      </span>
      <kbd class="listening-ratings__key">{{ card.key }}</kbd>
    </button>
  </div>
</template>

<style scoped>
.listening-ratings {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
}

.listening-ratings__card {
  --rating-color: var(--color-success);
  --rating-tint: var(--color-success-opacity-12);

  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  min-height: 7.5rem;
  padding: 1rem 0.5rem 1.6rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font: inherit;
  cursor: pointer;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}

.listening-ratings__card--fuzzy {
  --rating-color: var(--color-warning-200);
  --rating-tint: var(--color-warning-opacity-12);
}

.listening-ratings__card--lost {
  --rating-color: var(--color-danger);
  --rating-tint: var(--color-danger-opacity-15);
}

.listening-ratings__card:hover:not(:disabled),
.listening-ratings__card.is-selected {
  border-color: var(--rating-color);
  background: var(--rating-tint);
}

.listening-ratings__card:disabled {
  cursor: progress;
  opacity: 0.7;
}

.listening-ratings__icon {
  color: var(--rating-color);
  font-size: 1.5rem;
}

.listening-ratings__label {
  font-size: 1.05rem;
  font-weight: 600;
}

.listening-ratings__hint {
  color: var(--ui-muted);
  font-size: 0.78rem;
  line-height: 1.35;
  text-align: center;
}

.listening-ratings__key {
  position: absolute;
  bottom: 0.45rem;
  padding: 0 0.35rem;
  border: 1px solid var(--ui-border);
  border-radius: 4px;
  color: var(--ui-muted);
  font-family: inherit;
  font-size: 0.7rem;
}

/* Touch screens have no number keys to show. */
@media (hover: none) and (pointer: coarse) {
  .listening-ratings__key {
    display: none;
  }

  .listening-ratings__card {
    padding-bottom: 1rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .listening-ratings__card {
    transition: none;
  }
}
</style>
