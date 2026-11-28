<script setup lang="ts">
/** Inline failure of a stories action: what failed, then why (API error code or AI reason). */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { failureMessageKey } from './stories-failure';

const props = defineProps<{ title: string; error: unknown }>();

const { t } = useI18n();
const reason = computed(() => t(failureMessageKey(props.error)));
</script>

<template>
  <div class="stories-failure" role="alert">
    <i class="pi pi-exclamation-triangle stories-failure__icon" aria-hidden="true" />
    <p class="stories-failure__text">
      <strong class="stories-failure__title">{{ title }}</strong>
      {{ reason }}
    </p>
  </div>
</template>

<style scoped>
.stories-failure {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--color-danger);
  border-radius: 0.6rem;
  background: var(--color-danger-opacity-15);
  color: rgb(var(--ui-ink));
}

.stories-failure__icon {
  margin-top: 0.15rem;
  color: var(--color-danger);
}

.stories-failure__text {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.55;
}

.stories-failure__title {
  font-weight: 600;
}
</style>
