<script setup lang="ts">
/**
 * Body of a loaded listening run: the stage of its mode, or the report. Shows the "speech
 * service is down" banner of SPEC 6.10 above either.
 */
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ListeningMode } from 'src/models/practice-listening';
import ListeningDictationStage from './ListeningDictationStage.vue';
import ListeningMarkingStage from './ListeningMarkingStage.vue';
import ListeningPlaybackStage from './ListeningPlaybackStage.vue';
import ListeningReport from './ListeningReport.vue';
import type { ListeningRun } from './listening-run';

const props = defineProps<{ run: ListeningRun }>();

const emit = defineEmits<{ again: []; back: [] }>();

const STAGES: Record<ListeningMode, Component> = {
  marking: ListeningMarkingStage,
  dictation: ListeningDictationStage,
  playback: ListeningPlaybackStage,
};

const { t } = useI18n();
const { screen } = props.run;
const { ttsDown } = props.run.audio;
const stage = computed(() => STAGES[props.run.core.config.mode]);
</script>

<template>
  <div class="listening-content">
    <p v-if="ttsDown" class="listening-content__banner" role="status">
      <i class="pi pi-exclamation-triangle" aria-hidden="true" />
      <span>{{ t('practice.apiErrors.tts_unavailable') }}</span>
    </p>
    <ListeningReport
      v-if="screen === 'report'"
      :run="run"
      @again="emit('again')"
      @back="emit('back')"
    />
    <component :is="stage" v-else :run="run" />
  </div>
</template>

<style scoped>
.listening-content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  max-width: 52rem;
  margin: 0 auto;
}

.listening-content__banner {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0;
  padding: 0.65rem 0.85rem;
  border: 1px solid var(--color-warning-200);
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  color: rgb(var(--ui-ink));
  font-size: 0.88rem;
  line-height: 1.5;
}

.listening-content__banner .pi {
  margin-top: 0.15rem;
  color: var(--color-warning-200);
}
</style>
