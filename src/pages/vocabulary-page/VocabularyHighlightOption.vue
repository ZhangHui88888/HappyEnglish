<script setup lang="ts">
/** Which word lists the reader highlights (the IELTS list for now); known words are skipped. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useVocabularyStore } from 'src/stores/vocabulary';

const props = defineProps<{ total: number }>();

const { t, locale } = useI18n();
const vocabulary = useVocabularyStore();
const headingId = useId();

const name = computed(() => t('practice.common.builtinBooks.ielts'));
/** The formatted figure is shown; the number itself picks the plural case. */
const size = computed(() =>
  t(
    'practice.common.units.words',
    { count: new Intl.NumberFormat(locale.value).format(props.total) },
    props.total,
  ),
);
</script>

<template>
  <section class="vocabulary-highlight" :aria-labelledby="headingId">
    <div>
      <h2 :id="headingId" class="vocabulary-highlight__title">
        {{ t('practice.vocabulary.page.lists.title') }}
      </h2>
      <p class="vocabulary-highlight__hint">{{ t('practice.vocabulary.page.lists.hint') }}</p>
    </div>
    <label class="vocabulary-highlight__list" :class="{ 'is-selected': vocabulary.ieltsEnabled }">
      <span class="vocabulary-highlight__badge">{{ t('practice.vocabulary.card.ielts') }}</span>
      <span class="vocabulary-highlight__name">
        <strong>{{ name }}</strong>
        <small>{{ size }}</small>
      </span>
      <input
        v-model="vocabulary.ieltsEnabled"
        type="checkbox"
        :aria-label="t('practice.vocabulary.page.lists.toggle', { list: name })"
      />
    </label>
  </section>
</template>

<style scoped>
.vocabulary-highlight {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 2rem;
  margin: 1.5rem 0;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-panel);
}

.vocabulary-highlight__title {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.5;
}

.vocabulary-highlight__hint {
  margin: 0.4rem 0 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.vocabulary-highlight__list {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 250px;
  padding: 0.8rem 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  cursor: pointer;
}

.vocabulary-highlight__list.is-selected {
  border-color: var(--ui-accent);
}

.vocabulary-highlight__badge {
  margin-right: 0.4rem;
  padding: 0.7rem 0.5rem;
  border-radius: 7px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.vocabulary-highlight__name {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.25rem;
}

.vocabulary-highlight__name small {
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.vocabulary-highlight__list input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--ui-accent);
}

@media (max-width: 600px) {
  .vocabulary-highlight__list {
    width: 100%;
  }
}
</style>
