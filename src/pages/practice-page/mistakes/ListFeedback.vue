<script setup lang="ts">
/** Inline outcome of the list actions (never a toast): limits, the last notice, the last error. */
import { useI18n } from 'vue-i18n';
import { practiceErrorKey } from 'src/services/practice-error';
import type { ListAction } from './useListAction';

defineProps<{ action: ListAction; hints: readonly string[] }>();

const { t } = useI18n();
</script>

<template>
  <div class="list-feedback" aria-live="polite">
    <p v-for="hint in hints" :key="hint" class="list-feedback__line">{{ hint }}</p>
    <p v-if="action.notice" class="list-feedback__line list-feedback__line--notice">
      <i class="pi pi-check" aria-hidden="true" />
      {{ action.notice }}
    </p>
    <p v-if="action.error" class="list-feedback__line list-feedback__line--error" role="alert">
      <i class="pi pi-exclamation-triangle" aria-hidden="true" />
      {{ t(practiceErrorKey(action.error)) }}
    </p>
  </div>
</template>

<style scoped>
.list-feedback {
  display: grid;
  gap: 0.3rem;
}

.list-feedback:empty {
  display: none;
}

.list-feedback__line {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
  line-height: 1.5;
}

.list-feedback__line--notice {
  color: var(--color-success);
}

.list-feedback__line--error {
  color: var(--color-danger);
}
</style>
