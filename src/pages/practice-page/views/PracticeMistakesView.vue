<script setup lang="ts">
/**
 * Mistake book (`/practice/mistakes`): wrong words and wrong sentences. `?tab=sentences` selects
 * the sentence tab and switching tabs updates the query; the sentence panel (listening) loads
 * itself the first time it is opened.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import ListTabs from '../mistakes/ListTabs.vue';
import MistakeWordsPanel from '../mistakes/MistakeWordsPanel.vue';
import { useQueryTab } from '../mistakes/useQueryTab';

const SentenceMistakesPanel = defineAsyncComponent(
  () => import('../listening/SentenceMistakesPanel.vue'),
);

const { t } = useI18n();

/** Any value but `sentences` (or none) means the word tab. */
const tab = useQueryTab('tab', (value) => (value === 'sentences' ? 'sentences' : 'words'));
const sentencesOpened = ref(tab.value === 'sentences');

watch(tab, (value) => {
  if (value === 'sentences') sentencesOpened.value = true;
});

const tabs = computed(() => [
  { value: 'words', label: t('practice.mistakes.tabs.words') },
  { value: 'sentences', label: t('practice.mistakes.tabs.sentences') },
]);
</script>

<template>
  <ListTabs v-model:value="tab" :tabs="tabs">
    <template #words><MistakeWordsPanel /></template>
    <template #sentences><SentenceMistakesPanel v-if="sentencesOpened" /></template>
  </ListTabs>
</template>
