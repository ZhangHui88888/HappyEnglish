<script setup lang="ts">
/** Body of every practice view and component that has not been built yet. */
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <div class="practice-placeholder">
    <i class="pi pi-hourglass practice-placeholder__icon" aria-hidden="true" />
    <p class="practice-placeholder__text">{{ t('practice.common.states.comingSoon') }}</p>
  </div>
</template>

<style scoped>
.practice-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  min-height: 12rem;
  padding: 2rem 1.25rem;
  border: 1px dashed var(--ui-border);
  border-radius: 14px;
  color: var(--ui-muted);
  text-align: center;
}

.practice-placeholder__icon {
  font-size: 1.4rem;
}

.practice-placeholder__text {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.5;
}
</style>
