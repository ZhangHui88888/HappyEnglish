<script setup lang="ts">
/** Saved words (`/practice/favorites`): search, practice, remove, AI story. */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { LearnerWordItem } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import WordListBody from '../mistakes/WordListBody.vue';
import WordListEmpty from '../mistakes/WordListEmpty.vue';
import WordSearchField from '../mistakes/WordSearchField.vue';
import { useListAction } from '../mistakes/useListAction';
import { usePagedWords } from '../mistakes/usePagedWords';
import { useWordListLabels } from '../mistakes/useWordListLabels';
import { useWordSelection } from '../mistakes/useWordSelection';

const { t } = useI18n();
const { startWordSession } = usePracticeNavigation();
const { dateOf } = useWordListLabels();

const search = ref('');
const favorites = usePagedWords((page, pageSize) =>
  PracticeApi.listFavorites({ ...(search.value ? { q: search.value } : {}), page, pageSize }),
);
const selection = useWordSelection(favorites);
const action = useListAction();
const groups = computed(() => [{ key: 'saved', items: favorites.items }]);

watch(search, () => {
  selection.clear();
  void favorites.reload();
});

const savedOn = (item: LearnerWordItem): string =>
  item.favoritedAt
    ? t('practice.mistakes.favorites.savedOn', { date: dateOf(item.favoritedAt) })
    : '';

/** The selected words, or the saved words (the server takes the newest 200). */
function practice(): void {
  const wordKeys = [...selection.keys];
  void action.run('practice', async () => {
    await startWordSession(
      wordKeys.length > 0 ? { kind: 'favorites', wordKeys } : { kind: 'favorites' },
    );
    return '';
  });
}

/** Unsaves word by word; the words that were unsaved leave the list even when others failed. */
async function unsave(wordKeys: string[]): Promise<string> {
  const results = await Promise.allSettled(
    wordKeys.map((wordKey) => PracticeApi.setFavorite({ wordKey, favorite: false })),
  );
  const removed = wordKeys.filter((_key, index) => results[index]?.status === 'fulfilled');
  favorites.discard(removed);
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );
  if (failure) throw failure.reason;
  selection.clear();
  return t('practice.mistakes.favorites.removed', { count: removed.length });
}

function askRemove(): void {
  const wordKeys = [...selection.keys];
  action.confirmRun(
    {
      header: t('practice.mistakes.favorites.removeHeader'),
      message: t('practice.mistakes.favorites.removeMessage', { count: wordKeys.length }),
      acceptLabel: t('practice.common.actions.remove'),
    },
    'remove',
    () => unsave(wordKeys),
  );
}
</script>

<template>
  <section class="practice-favorites-view">
    <WordSearchField v-model="search" :label="t('practice.mistakes.list.search')" />
    <WordListBody
      :list="favorites"
      :action="action"
      :groups="groups"
      :selection="selection"
      :practice-all-label="t('practice.mistakes.favorites.practiceAll')"
      @practice="practice"
      @remove="askRemove"
    >
      <template #empty>
        <WordListEmpty v-if="search" icon="pi-search" :text="t('practice.common.states.noResults')">
          <Button
            icon="pi pi-times"
            text
            :label="t('practice.mistakes.list.clearSearch')"
            @click="search = ''"
          />
        </WordListEmpty>
        <WordListEmpty v-else icon="pi-bookmark" :text="t('practice.mistakes.favorites.empty')" />
      </template>
      <template #details="{ item }">{{ savedOn(item) }}</template>
    </WordListBody>
  </section>
</template>

<style scoped>
.practice-favorites-view {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  min-width: 0;
}
</style>
