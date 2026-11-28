<script setup lang="ts">
/** What the server made of a saved custom word book: totals, left-out duplicates and samples of problems. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { WordBookSaveResult } from 'src/models/practice';

const props = defineProps<{ result: WordBookSaveResult }>();

const { t } = useI18n();

const groups = computed(() =>
  [
    {
      key: 'invalid',
      title: t('practice.books.summary.invalid'),
      items: props.result.invalidLines,
    },
    {
      key: 'unmatched',
      title: t('practice.books.summary.unmatched'),
      items: props.result.unmatched,
    },
  ].filter((group) => group.items.length > 0),
);
</script>

<template>
  <div class="custom-book-summary">
    <p class="custom-book-summary__totals">
      <i class="pi pi-check-circle" aria-hidden="true" />
      <span>
        {{
          t('practice.books.summary.totals', {
            words: result.book.wordCount,
            chapters: result.book.chapterCount,
          })
        }}
      </span>
    </p>
    <p v-if="result.duplicates > 0" class="custom-book-summary__line">
      {{ t('practice.books.summary.duplicates', { count: result.duplicates }) }}
    </p>
    <section v-for="group in groups" :key="group.key" class="custom-book-summary__group">
      <h3 class="custom-book-summary__title">{{ group.title }}</h3>
      <ul class="custom-book-summary__items" :class="`custom-book-summary__items--${group.key}`">
        <li v-for="(item, index) in group.items" :key="index" lang="en">{{ item }}</li>
      </ul>
    </section>
    <p v-if="groups.length > 0" class="custom-book-summary__line">
      {{ t('practice.books.summary.sampleNote') }}
    </p>
  </div>
</template>

<style scoped>
.custom-book-summary {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: rgb(var(--ui-ink));
}

.custom-book-summary__totals {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.custom-book-summary__totals .pi {
  color: var(--color-success);
}

.custom-book-summary__line {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}

.custom-book-summary__group {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.custom-book-summary__title {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
}

.custom-book-summary__items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  max-height: 10rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.custom-book-summary__items li {
  padding: 0.15rem 0.5rem;
  border-radius: 6px;
  background: var(--white-opacity-6);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.custom-book-summary__items--invalid {
  flex-direction: column;
  flex-wrap: nowrap;
}

.custom-book-summary__items--invalid li {
  background: var(--color-danger-opacity-15);
  font-family: 'JetBrains Mono', Consolas, monospace;
}
</style>
