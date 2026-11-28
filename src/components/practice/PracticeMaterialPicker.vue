<script setup lang="ts">
/**
 * Select of a listening material (`v-model:material-id`), showing each title with its source.
 * Loads the materials itself. Attributes such as `input-id` or `class` go to the select. Opening
 * the list puts the focus into its labelled filter box, so typing filters right away.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Select from 'primevue/select';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { useListeningFormat } from 'src/composables/practice/listening/useListeningFormat';
import { practiceErrorKey } from 'src/services/practice-error';
import { PracticeListeningApi } from 'src/services/practice-listening-api';

defineOptions({ inheritAttrs: false });

defineProps<{ materialId?: number | undefined }>();

const emit = defineEmits<{ 'update:materialId': [value: number | undefined] }>();

const { t } = useI18n();
const { sourceLabel } = useListeningFormat();
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeListeningApi.listMaterials(),
);

interface MaterialOption {
  id: number;
  title: string;
  source: string;
}

const FILTER_FIELDS: string[] = ['title', 'source'];
/** Marks the filter box of the open list (it lives in an overlay outside this component). */
const FILTER_ATTRIBUTE = 'data-practice-material-filter';
/** The filter box has no label of its own. */
const filterPassThrough = computed(() => ({
  pcFilter: {
    root: { 'aria-label': t('practice.listening.picker.filter'), [FILTER_ATTRIBUTE]: '' },
  },
}));

/**
 * Typing right after opening the list filters it: the filter box takes the focus once the list
 * is shown (PrimeVue's own `auto-filter-focus` fails when the list closes within a millisecond).
 */
function focusFilter(): void {
  document.querySelector<HTMLInputElement>(`[${FILTER_ATTRIBUTE}]`)?.focus();
}

const options = computed<MaterialOption[]>(() =>
  (data.value?.materials ?? []).map((material) => ({
    id: material.id,
    title: material.title,
    source: sourceLabel(material),
  })),
);

const select = (value: unknown): void => {
  emit('update:materialId', typeof value === 'number' ? value : undefined);
};
</script>

<template>
  <div class="practice-material-picker">
    <Select
      v-bind="$attrs"
      :model-value="materialId ?? null"
      :options="options"
      option-label="title"
      option-value="id"
      :loading="loading"
      :placeholder="t('practice.listening.picker.placeholder')"
      :empty-message="t('practice.listening.picker.empty')"
      :aria-label="t('practice.listening.picker.label')"
      filter
      :filter-fields="FILTER_FIELDS"
      :filter-placeholder="t('practice.listening.picker.filter')"
      :pt="filterPassThrough"
      show-clear
      fluid
      @update:model-value="select"
      @show="focusFilter"
    >
      <template #option="{ option }">
        <span class="practice-material-picker__option">
          <span class="practice-material-picker__title">{{ option.title }}</span>
          <span class="practice-material-picker__source">{{ option.source }}</span>
        </span>
      </template>
    </Select>
    <p v-if="error !== undefined" class="practice-material-picker__error" role="alert">
      <span>{{ t(practiceErrorKey(error)) }}</span>
      <Button
        size="small"
        text
        icon="pi pi-refresh"
        :label="t('practice.common.actions.retry')"
        @click="reload"
      />
    </p>
  </div>
</template>

<style scoped>
.practice-material-picker {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
}

.practice-material-picker__option {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.practice-material-picker__title {
  overflow-wrap: anywhere;
}

.practice-material-picker__source {
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.practice-material-picker__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
  margin: 0;
  color: var(--color-danger);
  font-size: 0.82rem;
}
</style>
