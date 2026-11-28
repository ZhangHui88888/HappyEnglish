<script setup lang="ts">
/** Shows or hides the paragraph source text; the choice is the `listening.showSource` preference. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

const { t } = useI18n();
const store = usePracticePreferencesStore();

const shown = computed(() => store.preferences.listening.showSource);
const label = computed(() =>
  shown.value
    ? t('practice.listeningSession.source.hide')
    : t('practice.listeningSession.source.show'),
);
const icon = computed(() => (shown.value ? 'pi pi-eye-slash' : 'pi pi-eye'));

function toggle(): void {
  store.update('listening', { showSource: !shown.value });
}
</script>

<template>
  <Button :icon="icon" :label="label" severity="secondary" size="small" text @click="toggle" />
</template>
