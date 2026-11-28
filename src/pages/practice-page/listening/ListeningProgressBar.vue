<script setup lang="ts">
/** Ratings of a material as a stacked bar with a legend, plus its dictation summary. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ListeningProgress } from 'src/models/practice-listening';
import { useListeningFormat } from 'src/composables/practice/listening/useListeningFormat';

const props = defineProps<{ progress: ListeningProgress; sentenceCount: number }>();

const { t } = useI18n();
const { percent } = useListeningFormat();

type SegmentKey = 'understood' | 'fuzzy' | 'lost' | 'unrated';

interface Segment {
  key: SegmentKey;
  label: string;
  count: number;
  width: string;
}

const segments = computed<Segment[]>(() => {
  const { understood, fuzzy, lost, rated } = props.progress;
  const total = Math.max(props.sentenceCount, rated, 1);
  const unrated = Math.max(props.sentenceCount - rated, 0);
  const entry = (key: SegmentKey, label: string, count: number): Segment => ({
    key,
    label,
    count,
    width: `${(count / total) * 100}%`,
  });
  return [
    entry('understood', t('practice.common.ratings.understood'), understood),
    entry('fuzzy', t('practice.common.ratings.fuzzy'), fuzzy),
    entry('lost', t('practice.common.ratings.lost'), lost),
    entry('unrated', t('practice.listening.card.unrated'), unrated),
  ];
});

const dictationText = computed(() => {
  const { dictated, averageAccuracy } = props.progress;
  if (dictated === 0 || averageAccuracy === undefined) {
    return t('practice.listening.card.noDictation');
  }
  return t('practice.listening.card.dictation', {
    dictated,
    total: props.sentenceCount,
    accuracy: percent(averageAccuracy),
  });
});
</script>

<template>
  <div class="listening-progress">
    <!-- The legend below carries the same numbers as text. -->
    <div class="listening-progress__bar" aria-hidden="true">
      <span
        v-for="segment in segments"
        :key="segment.key"
        class="listening-progress__segment"
        :class="`listening-progress__segment--${segment.key}`"
        :style="{ width: segment.width }"
      />
    </div>
    <ul class="listening-progress__legend">
      <li v-for="segment in segments" :key="segment.key" class="listening-progress__item">
        <span
          class="listening-progress__dot"
          :class="`listening-progress__segment--${segment.key}`"
          aria-hidden="true"
        />
        <span>{{ segment.label }}</span>
        <strong class="listening-progress__count">{{ segment.count }}</strong>
      </li>
    </ul>
    <p class="listening-progress__dictation">{{ dictationText }}</p>
  </div>
</template>

<style scoped>
.listening-progress {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.listening-progress__bar {
  display: flex;
  height: 0.5rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--white-opacity-8);
}

.listening-progress__segment--understood {
  background: var(--color-success);
}

.listening-progress__segment--fuzzy {
  background: var(--color-warning-200);
}

.listening-progress__segment--lost {
  background: var(--color-danger);
}

.listening-progress__segment--unrated {
  background: var(--white-opacity-15);
}

.listening-progress__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.85rem;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.listening-progress__item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.listening-progress__dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
}

.listening-progress__count {
  color: rgb(var(--ui-ink));
  font-weight: 600;
}

.listening-progress__dictation {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}
</style>
