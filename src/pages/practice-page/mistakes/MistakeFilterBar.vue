<script setup lang="ts">
/** Filter bar of the mistake book: search, a toggle for the detailed filters, "clear filters". */
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import MistakeFilterFields from './MistakeFilterFields.vue';
import WordSearchField from './WordSearchField.vue';
import { activeFilterCount, type MistakeFilters } from './mistake-filters';

const props = defineProps<{ filters: MistakeFilters }>();

const emit = defineEmits<{ patch: [patch: Partial<MistakeFilters>]; reset: [] }>();

const { t } = useI18n();
const fieldsId = useId();
const expanded = ref(false);

const active = computed(() => activeFilterCount(props.filters));
const toggleLabel = computed(() =>
  active.value > 0
    ? t('practice.mistakes.filters.toggleActive', { count: active.value })
    : t('practice.mistakes.filters.toggle'),
);
const canReset = computed(() => active.value > 0 || props.filters.q.trim() !== '');
</script>

<template>
  <div class="mistake-filter-bar">
    <div class="mistake-filter-bar__main">
      <div class="mistake-filter-bar__search">
        <WordSearchField
          :model-value="filters.q"
          :label="t('practice.mistakes.list.search')"
          @update:model-value="emit('patch', { q: $event })"
        />
      </div>
      <Button
        icon="pi pi-sliders-h"
        size="small"
        text
        :label="toggleLabel"
        :aria-expanded="expanded"
        :aria-controls="fieldsId"
        @click="expanded = !expanded"
      />
      <Button
        v-if="canReset"
        icon="pi pi-filter-slash"
        size="small"
        text
        :label="t('practice.mistakes.filters.clear')"
        @click="emit('reset')"
      />
    </div>
    <MistakeFilterFields
      v-if="expanded"
      :id="fieldsId"
      :filters="filters"
      @patch="emit('patch', $event)"
    />
  </div>
</template>

<style scoped>
.mistake-filter-bar {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.mistake-filter-bar__main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.6rem;
}

.mistake-filter-bar__search {
  flex: 1 1 14rem;
  min-width: 0;
}
</style>
