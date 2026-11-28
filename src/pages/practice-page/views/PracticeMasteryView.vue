<script setup lang="ts">
/**
 * Mastery list (`/practice/mastery`): long-term and short-term words, each tab with its count.
 * `?level=familiar` / `?level=mastered` selects the tab, and switching tabs updates the query.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { MasteryLevel } from 'src/models/practice';
import MasteryWordList from '../mastery/MasteryWordList.vue';
import ListTabs from '../mistakes/ListTabs.vue';
import { useQueryTab } from '../mistakes/useQueryTab';
import type { ListTab } from '../mistakes/word-list-format';

const LEVELS: readonly MasteryLevel[] = ['mastered', 'familiar'];

const { t } = useI18n();
const { openView } = usePracticeNavigation();

/** Any value but `familiar` (or none) means the long-term tab. */
const level = useQueryTab('level', (value) => (value === 'familiar' ? 'familiar' : 'mastered'));

/** Both counts come with every page of either tab. */
const counts = ref<Record<MasteryLevel, number>>();

const tabs = computed<ListTab[]>(() =>
  LEVELS.map((value) => ({
    value,
    label: t(`practice.common.mastery.${value}`),
    ...(counts.value ? { count: counts.value[value] } : {}),
  })),
);
</script>

<template>
  <section class="practice-mastery-view">
    <div class="practice-mastery-view__intro">
      <p class="practice-mastery-view__text">{{ t('practice.mistakes.mastery.intro') }}</p>
      <Button
        icon="pi pi-gauge"
        size="small"
        text
        :label="t('practice.mistakes.mastery.vocabTest')"
        @click="openView('vocab-test')"
      />
    </div>
    <ListTabs v-model:value="level" :tabs="tabs" lazy>
      <template #mastered><MasteryWordList level="mastered" @counts="counts = $event" /></template>
      <template #familiar><MasteryWordList level="familiar" @counts="counts = $event" /></template>
    </ListTabs>
  </section>
</template>

<style scoped>
.practice-mastery-view {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.practice-mastery-view__intro {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 1rem;
}

.practice-mastery-view__text {
  flex: 1 1 20rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.55;
}
</style>
