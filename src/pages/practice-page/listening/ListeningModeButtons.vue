<script setup lang="ts">
/**
 * The three ways to open a listening material: marking, sentence dictation, playback. Each
 * button's accessible name also names the material (a page shows many materials).
 */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { ListeningMaterialSummary, ListeningMode } from 'src/models/practice-listening';

const props = defineProps<{ material: Pick<ListeningMaterialSummary, 'id' | 'title'> }>();

const { t } = useI18n();
const { openListening } = usePracticeNavigation();

interface ModeEntry {
  mode: ListeningMode;
  icon: string;
  /** Marking is the main mode of intensive listening; the others are secondary buttons. */
  severity: 'secondary' | undefined;
}

const MODES: readonly ModeEntry[] = [
  { mode: 'marking', icon: 'pi pi-flag', severity: undefined },
  { mode: 'dictation', icon: 'pi pi-pencil', severity: 'secondary' },
  { mode: 'playback', icon: 'pi pi-play', severity: 'secondary' },
];

const open = (mode: ListeningMode): void => {
  openListening({ materialId: props.material.id, mode });
};

const nameOf = (mode: ListeningMode): string =>
  t('practice.listening.card.openMode', {
    mode: t(`practice.listening.modes.${mode}`),
    title: props.material.title,
  });
</script>

<template>
  <div class="listening-mode-buttons">
    <Button
      v-for="entry in MODES"
      :key="entry.mode"
      size="small"
      :icon="entry.icon"
      :label="t(`practice.listening.modes.${entry.mode}`)"
      :aria-label="nameOf(entry.mode)"
      :severity="entry.severity"
      :outlined="entry.severity !== undefined"
      @click="open(entry.mode)"
    />
  </div>
</template>

<style scoped>
.listening-mode-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
