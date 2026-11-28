<script setup lang="ts">
/** Foot of a paged word list: how many rows are shown, "load more", and its failure. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { practiceErrorKey } from 'src/services/practice-error';
import type { PagedWords } from './usePagedWords';

defineProps<{ list: PagedWords }>();

const { t } = useI18n();
</script>

<template>
  <div class="word-list-more">
    <span class="word-list-more__count">{{
      t('practice.mistakes.list.showing', { shown: list.items.length, total: list.total })
    }}</span>
    <Button
      v-if="list.hasMore"
      icon="pi pi-angle-down"
      size="small"
      text
      :label="t('practice.mistakes.list.loadMore')"
      :loading="list.loadingMore"
      @click="list.loadMore()"
    />
    <p v-if="list.moreError" class="word-list-more__error" role="alert">
      {{ t(practiceErrorKey(list.moreError)) }}
    </p>
  </div>
</template>

<style scoped>
.word-list-more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0 0.5rem;
}

.word-list-more__count {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.word-list-more__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.82rem;
}
</style>
