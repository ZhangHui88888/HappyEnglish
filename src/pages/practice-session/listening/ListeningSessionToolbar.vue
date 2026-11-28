<script setup lang="ts">
/**
 * Actions in the session bar: switch the mode of the material (not for the mistake book),
 * listening options, and the report.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';
import type { ListeningMode } from 'src/models/practice-listening';
import ListeningOptionsButton from './ListeningOptionsButton.vue';
import type { ListeningRun } from './listening-run';
import { LISTENING_MODES } from './listening-session-config';

const props = defineProps<{ run: ListeningRun }>();

const emit = defineEmits<{ switchMode: [mode: ListeningMode] }>();

const { t } = useI18n();
const { screen } = props.run;
const { config } = props.run.core;
const menu = ref<InstanceType<typeof Menu> | null>(null);
const canSwitchMode = config.materialId !== undefined;

const modeItems = computed<MenuItem[]>(() =>
  LISTENING_MODES.map((mode) => ({
    label: t(`practice.listeningSession.modes.${mode}`),
    icon: mode === config.mode ? 'pi pi-check' : 'pi pi-fw',
    disabled: mode === config.mode,
    command: () => emit('switchMode', mode),
  })),
);

function openModes(event: Event): void {
  menu.value?.toggle(event);
}
</script>

<template>
  <div class="listening-toolbar">
    <template v-if="canSwitchMode">
      <Button
        v-tooltip.bottom="t('practice.common.labels.mode')"
        icon="pi pi-th-large"
        severity="secondary"
        text
        rounded
        aria-haspopup="menu"
        :aria-label="t('practice.common.labels.mode')"
        @click="openModes"
      />
      <Menu ref="menu" :model="modeItems" popup />
    </template>
    <ListeningOptionsButton />
    <Button
      v-if="screen === 'stage'"
      v-tooltip.bottom="t('practice.listeningSession.toolbar.report')"
      icon="pi pi-chart-bar"
      severity="secondary"
      text
      rounded
      :aria-label="t('practice.listeningSession.toolbar.report')"
      @click="run.openReport()"
    />
  </div>
</template>

<style scoped>
.listening-toolbar {
  display: flex;
  align-items: center;
  gap: 0.15rem;
}
</style>
