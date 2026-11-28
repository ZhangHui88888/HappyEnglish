<template>
  <Button
    :label="label"
    :icon="icon"
    :title="title"
    :aria-pressed="isActive"
    :loading="isPending"
    size="small"
    severity="secondary"
    outlined
    class="reader-fullscreen-button"
    @click="toggle"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { computed } from 'vue';
import Button from 'primevue/button';
import { useReaderFullscreen } from 'src/composables/book-details/useReaderFullscreen';

const { isActive, isPending, toggle } = useReaderFullscreen();
const label = computed(() =>
  isActive.value ? t('workbench.exitFullscreen') : t('workbench.fullscreen'),
);
const icon = computed(() => (isActive.value ? 'pi pi-window-minimize' : 'pi pi-window-maximize'));
const title = computed(() =>
  isActive.value ? t('workbench.exitFullscreenHint') : t('workbench.fullscreenHint'),
);
</script>

<style scoped>
.reader-fullscreen-button.p-button {
  flex-shrink: 0;
  white-space: nowrap;
  color: var(--ui-accent);
  border-color: var(--ui-border);
  background: var(--ui-card);
}

.reader-fullscreen-button.p-button:hover {
  border-color: var(--ui-accent);
  background: var(--ui-panel);
}
</style>
