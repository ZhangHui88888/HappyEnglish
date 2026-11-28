<script setup lang="ts">
/** Opens the listening material of a story for intensive listening or sentence dictation. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { ListeningMode } from 'src/models/practice-listening';

const props = defineProps<{ materialId: number }>();

const { t } = useI18n();
const { openListening } = usePracticeNavigation();

const open = (mode: ListeningMode): void => {
  openListening({ materialId: props.materialId, mode });
};
</script>

<template>
  <div class="story-listen-actions">
    <Button
      icon="pi pi-headphones"
      size="small"
      :label="t('practice.stories.listen')"
      @click="open('marking')"
    />
    <Button
      icon="pi pi-pencil"
      size="small"
      outlined
      :label="t('practice.stories.dictate')"
      @click="open('dictation')"
    />
  </div>
</template>

<style scoped>
.story-listen-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
