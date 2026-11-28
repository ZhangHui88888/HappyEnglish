<script setup lang="ts">
/**
 * The sentences of a report worth practising again: number, English text, the material (for the
 * mistake book) and why — fuzzy, lost, or the accuracy of an imperfect dictation.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { isImperfect, toPercent } from './listening-sentences';
import type { SessionSentence } from './listening-types';

const props = defineProps<{ sentences: SessionSentence[] }>();

const { t } = useI18n();

function tagsOf(sentence: SessionSentence): Array<{ key: string; label: string }> {
  const tags: Array<{ key: string; label: string }> = [];
  if (sentence.rating === 'fuzzy' || sentence.rating === 'lost') {
    tags.push({ key: sentence.rating, label: t(`practice.common.ratings.${sentence.rating}`) });
  }
  if (isImperfect(sentence)) {
    const percent = toPercent(sentence.dictationLast ?? 0);
    tags.push({
      key: 'dictation',
      label: t('practice.listeningSession.report.dictationScore', { percent }),
    });
  }
  return tags;
}

const items = computed(() =>
  props.sentences.map((sentence) => ({
    id: sentence.id,
    ordinal: sentence.ordinal,
    text: sentence.textEn,
    material: sentence.materialTitle ?? '',
    tags: tagsOf(sentence),
  })),
);
</script>

<template>
  <ol class="listening-review">
    <li v-for="item in items" :key="item.id" class="listening-review__item">
      <span class="listening-review__ordinal">{{ item.ordinal }}</span>
      <div>
        <p class="listening-review__text" lang="en">{{ item.text }}</p>
        <p v-if="item.material" class="listening-review__material">{{ item.material }}</p>
      </div>
      <span class="listening-review__tags">
        <span
          v-for="tag in item.tags"
          :key="tag.key"
          class="listening-review__tag"
          :class="`listening-review__tag--${tag.key}`"
        >
          {{ tag.label }}
        </span>
      </span>
    </li>
  </ol>
</template>

<style scoped>
.listening-review {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.listening-review__item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.6rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-panel);
}

.listening-review__ordinal {
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.listening-review__text {
  margin: 0;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.listening-review__material {
  margin: 0.15rem 0 0;
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.listening-review__tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.25rem;
}

.listening-review__tag {
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--white-opacity-8);
  font-size: 0.72rem;
  white-space: nowrap;
}

.listening-review__tag--fuzzy {
  background: var(--color-warning-opacity-12);
}

.listening-review__tag--lost,
.listening-review__tag--dictation {
  background: var(--color-danger-opacity-15);
}

@media (max-width: 480px) {
  .listening-review__item {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .listening-review__tags {
    grid-column: 2;
    justify-content: flex-start;
  }
}
</style>
