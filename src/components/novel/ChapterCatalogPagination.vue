<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { computed } from 'vue';
import { CHAPTERS_PER_CATALOG_PAGE } from 'src/composables/book-details/useChapterCatalogPagination';

const props = defineProps<{
  page: number;
  pageCount: number;
  totalCount: number;
}>();

const emit = defineEmits<{
  change: [page: number];
}>();

const pageOptions = computed(() =>
  Array.from({ length: props.pageCount }, (_, index) => index + 1),
);
const rangeStart = computed(() => (props.page - 1) * CHAPTERS_PER_CATALOG_PAGE + 1);
const rangeEnd = computed(() => Math.min(props.page * CHAPTERS_PER_CATALOG_PAGE, props.totalCount));
const canGoPrevious = computed(() => props.page > 1);
const canGoNext = computed(() => props.page < props.pageCount);

const changePage = (page: number) => emit('change', page);
const onPageSelect = (event: Event) => {
  const target = event.target as HTMLSelectElement;
  changePage(Number(target.value));
};
</script>

<template>
  <nav v-if="pageCount > 1" class="catalog-pagination" :aria-label="t('workbench.catalog')">
    <span class="catalog-pagination-range">{{ rangeStart }}–{{ rangeEnd }} / {{ totalCount }}</span>
    <div class="catalog-pagination-controls">
      <button
        type="button"
        class="catalog-page-button"
        :disabled="!canGoPrevious"
        :aria-label="t('workbench.previousPage')"
        @click="changePage(page - 1)"
      >
        <i class="pi pi-chevron-left" aria-hidden="true" />
      </button>
      <label class="catalog-page-jump">
        <span class="sr-only">{{ t('workbench.catalog') }}</span>
        <select :value="page" :aria-label="t('workbench.catalog')" @change="onPageSelect">
          <option v-for="option in pageOptions" :key="option" :value="option">
            {{ t('workbench.pageNumber', { page: option }) }}
          </option>
        </select>
        <span>/ {{ pageCount }}</span>
      </label>
      <button
        type="button"
        class="catalog-page-button"
        :disabled="!canGoNext"
        :aria-label="t('workbench.nextPage')"
        @click="changePage(page + 1)"
      >
        <i class="pi pi-chevron-right" aria-hidden="true" />
      </button>
    </div>
  </nav>
</template>

<style scoped>
.catalog-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.4rem 0.35rem 0.15rem;
  color: var(--moon-opacity-60);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
}

.catalog-pagination-range {
  flex-shrink: 0;
  white-space: nowrap;
}

.catalog-pagination-controls,
.catalog-page-jump {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.catalog-page-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.65rem;
  height: 1.65rem;
  padding: 0;
  border: 1px solid var(--white-opacity-10);
  border-radius: 6px;
  background: var(--white-opacity-4);
  color: var(--moon-opacity-80);
  cursor: pointer;
}

.catalog-page-button:not(:disabled):hover {
  border-color: var(--primary-opacity-30);
  background: var(--white-opacity-8);
}

.catalog-page-button:disabled {
  opacity: 0.35;
  cursor: default;
}

.catalog-page-button i {
  font-size: 0.65rem;
}

.catalog-page-jump select {
  max-width: 5.1rem;
  height: 1.65rem;
  padding: 0 0.3rem;
  border: 1px solid var(--white-opacity-10);
  border-radius: 6px;
  background: var(--night-200);
  color: var(--moon-opacity-85);
  font: inherit;
  cursor: pointer;
}

.catalog-page-button:focus-visible,
.catalog-page-jump select:focus-visible {
  outline: 2px solid var(--primary-opacity-50);
  outline-offset: 1px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
