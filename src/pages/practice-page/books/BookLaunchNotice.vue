<script setup lang="ts">
/**
 * Inline notice of a chapter session that could not be started. "Every word is mastered" offers
 * to practise the chapter again with mastered words included.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { ApiError } from 'src/services/api-client';
import { practiceErrorKey } from 'src/services/practice-error';

const props = withDefaults(
  defineProps<{
    error: unknown;
    /** Name of what could not be started: a book or a chapter. */
    context: string;
    busy?: boolean | undefined;
  }>(),
  { busy: false },
);

const emit = defineEmits<{ retryMastered: []; dismiss: [] }>();

const { t } = useI18n();

const allMastered = computed(
  () => props.error instanceof ApiError && props.error.code === 'all_mastered',
);
</script>

<template>
  <div class="book-launch-notice" role="alert">
    <i class="pi pi-info-circle book-launch-notice__icon" aria-hidden="true" />
    <p class="book-launch-notice__text">
      <strong>{{ t('practice.books.launch.failed', { name: context }) }}</strong>
      <span>{{ t(practiceErrorKey(error)) }}</span>
    </p>
    <div class="book-launch-notice__actions">
      <Button
        v-if="allMastered"
        size="small"
        icon="pi pi-replay"
        :label="t('practice.books.launch.includeMastered')"
        :loading="busy"
        @click="emit('retryMastered')"
      />
      <Button
        size="small"
        text
        rounded
        icon="pi pi-times"
        :aria-label="t('practice.common.actions.close')"
        @click="emit('dismiss')"
      />
    </div>
  </div>
</template>

<style scoped>
.book-launch-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 0.85rem;
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--color-warning-200);
  border-radius: 12px;
  background: var(--color-warning-opacity-12);
  color: rgb(var(--ui-ink));
}

.book-launch-notice__icon {
  color: var(--color-warning-200);
  font-size: 1.1rem;
}

.book-launch-notice__text {
  display: flex;
  flex: 1 1 14rem;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.5;
}

.book-launch-notice__actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
}
</style>
