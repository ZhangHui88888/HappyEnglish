<script setup lang="ts">
/** One page of the reading word list: each word with its meaning and a known / learn-again button. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { VocabularyEntry } from 'src/models/learning';
import { useVocabularyStore } from 'src/stores/vocabulary';
import type { VocabularyGroup } from './useVocabularyFilter';

const props = defineProps<{
  entries: readonly VocabularyEntry[];
  group: VocabularyGroup;
  page: number;
  pages: number;
  /** Words matching the search in the group, over all pages. */
  count: number;
}>();

const emit = defineEmits<{ 'update:page': [page: number] }>();

const { t } = useI18n();
const vocabulary = useVocabularyStore();

/** Words to learn can be marked as known; known words can go back to learning. */
const action = computed(() =>
  props.group === 'learning'
    ? { icon: 'pi pi-check', label: t('practice.common.wordCard.markKnown'), mastered: true }
    : { icon: 'pi pi-undo', label: t('practice.vocabulary.page.relearn'), mastered: false },
);

const status = computed(() =>
  t('practice.vocabulary.page.pagination.status', {
    page: props.page,
    pages: props.pages,
    words: t('practice.common.units.words', { count: props.count }),
  }),
);
</script>

<template>
  <ul class="vocabulary-word-list">
    <li v-for="entry in entries" :key="entry.id" class="vocabulary-word-list__item">
      <div class="vocabulary-word-list__copy">
        <strong lang="en">{{ entry.headword }}</strong>
        <p v-if="entry.definitionZh" lang="zh-CN">{{ entry.definitionZh }}</p>
        <p v-else>{{ t('practice.common.wordCard.noDefinition') }}</p>
      </div>
      <Button
        class="vocabulary-word-list__action"
        size="small"
        outlined
        :icon="action.icon"
        :label="action.label"
        :aria-label="
          t('practice.vocabulary.page.entryAction', { action: action.label, word: entry.headword })
        "
        @click="vocabulary.setMastered(entry.id, action.mastered)"
      />
    </li>
  </ul>
  <nav
    class="vocabulary-word-list__pages"
    :aria-label="t('practice.vocabulary.page.pagination.label')"
  >
    <Button
      text
      :label="t('practice.vocabulary.page.pagination.previous')"
      :disabled="page <= 1"
      @click="emit('update:page', page - 1)"
    />
    <span class="vocabulary-word-list__status">{{ status }}</span>
    <Button
      text
      :label="t('practice.vocabulary.page.pagination.next')"
      :disabled="page >= pages"
      @click="emit('update:page', page + 1)"
    />
  </nav>
</template>

<style scoped>
.vocabulary-word-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.8rem;
  margin: 1rem 0;
  padding: 0;
  list-style: none;
}

.vocabulary-word-list__item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.15rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
}

.vocabulary-word-list__action {
  flex-shrink: 0;
}

.vocabulary-word-list__copy {
  min-width: 0;
}

.vocabulary-word-list__copy strong {
  font-family: Georgia, serif;
  font-size: 1.2rem;
  overflow-wrap: anywhere;
}

.vocabulary-word-list__copy p {
  margin: 0.35rem 0 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.7;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.vocabulary-word-list__pages {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 1rem 0;
}

@media (max-width: 600px) {
  .vocabulary-word-list {
    grid-template-columns: 1fr;
  }
}
</style>
