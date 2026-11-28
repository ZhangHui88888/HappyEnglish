<script setup lang="ts">
/** Group switch ("to learn" / "known", with their sizes) and the search of the reading word list. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import type { VocabularyGroup } from './useVocabularyFilter';

const props = defineProps<{
  group: VocabularyGroup;
  query: string;
  learning: number;
  mastered: number;
}>();

const emit = defineEmits<{
  'update:group': [group: VocabularyGroup];
  'update:query': [query: string];
}>();

const { t } = useI18n();

const options = computed(() => [
  {
    value: 'learning' as const,
    label: t('practice.vocabulary.page.groups.learning', { count: props.learning }),
  },
  {
    value: 'mastered' as const,
    label: t('practice.vocabulary.page.groups.mastered', { count: props.mastered }),
  },
]);
</script>

<template>
  <div class="vocabulary-toolbar">
    <div
      class="vocabulary-toolbar__groups"
      role="group"
      :aria-label="t('practice.vocabulary.page.groups.label')"
    >
      <Button
        v-for="option in options"
        :key="option.value"
        :outlined="group !== option.value"
        :aria-pressed="group === option.value"
        :label="option.label"
        @click="emit('update:group', option.value)"
      />
    </div>
    <label class="vocabulary-toolbar__search">
      <i class="pi pi-search" aria-hidden="true" />
      <InputText
        class="vocabulary-toolbar__input"
        type="search"
        :model-value="query"
        :placeholder="t('practice.vocabulary.page.search.placeholder')"
        :aria-label="t('practice.vocabulary.page.search.label')"
        @update:model-value="emit('update:query', $event ?? '')"
      />
    </label>
  </div>
</template>

<style scoped>
.vocabulary-toolbar,
.vocabulary-toolbar__groups {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.vocabulary-toolbar {
  justify-content: space-between;
}

.vocabulary-toolbar__search {
  position: relative;
}

.vocabulary-toolbar__search > i {
  position: absolute;
  top: 50%;
  left: 0.8rem;
  color: var(--ui-muted);
  transform: translateY(-50%);
}

.vocabulary-toolbar__input {
  width: 280px;
  padding-left: 2.3rem;
}

@media (max-width: 600px) {
  .vocabulary-toolbar__search,
  .vocabulary-toolbar__input {
    width: 100%;
  }
}
</style>
