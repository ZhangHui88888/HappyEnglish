<script setup lang="ts">
/** Shown when no AI model is set up: the AI actions stay disabled and the AI models page is one click away. */
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import Button from 'primevue/button';

const { t } = useI18n();
</script>

<template>
  <div class="stories-model-notice" role="status">
    <i class="pi pi-sparkles stories-model-notice__icon" aria-hidden="true" />
    <p class="stories-model-notice__text">{{ t('practice.common.states.noModel') }}</p>
    <Button
      :as="RouterLink"
      to="/ai"
      class="stories-model-notice__link"
      icon="pi pi-cog"
      size="small"
      :label="t('workbench.aiModels')"
    />
  </div>
</template>

<style scoped>
.stories-model-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--color-warning-200);
  border-radius: 0.75rem;
  background: var(--color-warning-opacity-12);
}

.stories-model-notice__icon {
  color: var(--color-warning-200);
  font-size: 1.15rem;
}

.stories-model-notice__text {
  flex: 1 1 16rem;
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.9rem;
  line-height: 1.55;
}

.stories-model-notice__link {
  flex: 0 0 auto;
  text-decoration: none;
}
</style>
