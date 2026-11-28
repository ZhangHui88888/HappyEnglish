<script setup lang="ts">
/** Dialog to pick story words from the newest words of the mistake book or of the saved words. */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import InputText from 'primevue/inputtext';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { LearnerWordItem } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { toWordKey } from 'src/shared/practice-words';
import type { StoryWordSource } from './story-words';

const props = defineProps<{
  visible: boolean;
  source: StoryWordSource;
  /** Words already in the list; they are not offered again. */
  taken: readonly string[];
}>();

const emit = defineEmits<{ 'update:visible': [value: boolean]; pick: [words: string[]] }>();

const { t } = useI18n();
const filter = ref('');
const selected = ref<string[]>([]);

const query = { pageSize: PRACTICE_LIMITS.pageSize.max };
const { data, loading, error, reload } = useAsyncResource(
  () =>
    props.source === 'errors'
      ? PracticeApi.listErrorWords(query)
      : PracticeApi.listFavorites(query),
  { immediate: false },
);

watch(
  () => props.visible,
  (open) => {
    if (!open) return;
    filter.value = '';
    selected.value = [];
    void reload();
  },
  { immediate: true },
);

const takenKeys = computed(() => new Set(props.taken.map(toWordKey)));
const items = computed(() => data.value?.items ?? []);
const offered = computed(() => items.value.filter((item) => !takenKeys.value.has(item.wordKey)));
const rows = computed(() => {
  const needle = filter.value.trim().toLowerCase();
  return needle
    ? offered.value.filter((item) => item.headword.toLowerCase().includes(needle))
    : offered.value;
});
const capacity = computed(() =>
  Math.max(PRACTICE_LIMITS.storyPromptWords.max - props.taken.length, 0),
);
const full = computed(() => selected.value.length >= capacity.value);

const title = computed(() =>
  props.source === 'errors'
    ? t('practice.stories.picker.errorsTitle')
    : t('practice.stories.picker.favoritesTitle'),
);
const emptyText = computed(() => {
  if (items.value.length === 0) {
    return props.source === 'errors'
      ? t('practice.stories.picker.errorsEmpty')
      : t('practice.stories.picker.favoritesEmpty');
  }
  return offered.value.length === 0
    ? t('practice.stories.picker.allTaken')
    : t('practice.common.states.noResults');
});
const partialText = computed(() => {
  const total = data.value?.total ?? 0;
  return total > items.value.length
    ? t('practice.stories.picker.partial', { shown: items.value.length, total })
    : '';
});

const meaningOf = (item: LearnerWordItem): string => {
  const sense = item.shortDefinition;
  return sense ? `${sense.pos} ${sense.text}`.trim() : (item.definition.split('\n')[0] ?? '');
};
const rowId = (index: number): string => `story-word-pick-${String(index)}`;
const isLocked = (headword: string): boolean => full.value && !selected.value.includes(headword);

const close = (): void => {
  emit('update:visible', false);
};

const confirm = (): void => {
  emit('pick', [...selected.value]);
  close();
};
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="title"
    desktop-width="34rem"
    tablet-width="min(34rem, 92vw)"
    tablet-height="auto"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="story-picker">
      <InputText
        v-model="filter"
        type="search"
        class="story-picker__filter"
        :placeholder="t('practice.stories.picker.filter')"
        :aria-label="t('practice.stories.picker.filter')"
      />
      <p class="story-picker__hint">
        {{ t('practice.stories.picker.capacity', { count: capacity - selected.length }) }}
      </p>
      <PracticeAsyncState
        :loading="loading"
        :error="error"
        :empty="rows.length === 0"
        :empty-text="emptyText"
        @retry="reload"
      >
        <ul class="story-picker__list">
          <li v-for="(item, index) in rows" :key="item.wordKey" class="story-picker__row">
            <Checkbox
              v-model="selected"
              :value="item.headword"
              :input-id="rowId(index)"
              :disabled="isLocked(item.headword)"
            />
            <label :for="rowId(index)" class="story-picker__label">
              <span class="story-picker__word" lang="en">{{ item.headword }}</span>
              <span class="story-picker__meaning">{{ meaningOf(item) }}</span>
            </label>
          </li>
        </ul>
        <p v-if="partialText" class="story-picker__hint">{{ partialText }}</p>
      </PracticeAsyncState>
    </div>
    <template #footer>
      <Button
        severity="secondary"
        text
        :label="t('practice.common.actions.cancel')"
        @click="close"
      />
      <Button
        icon="pi pi-plus"
        :label="t('practice.stories.picker.add', { count: selected.length })"
        :disabled="selected.length === 0"
        @click="confirm"
      />
    </template>
  </AdaptiveDialog>
</template>

<style scoped>
.story-picker {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.story-picker__filter {
  width: 100%;
}

.story-picker__hint {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.story-picker__list {
  display: flex;
  flex-direction: column;
  max-height: min(50vh, 26rem);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.story-picker__row {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.45rem 0.25rem;
  border-bottom: 1px solid var(--ui-border);
}

.story-picker__label {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.15rem 0.6rem;
  min-width: 0;
  cursor: pointer;
}

.story-picker__word {
  color: rgb(var(--ui-ink));
  font-weight: 600;
}

.story-picker__meaning {
  overflow: hidden;
  color: var(--ui-muted);
  font-size: 0.85rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
