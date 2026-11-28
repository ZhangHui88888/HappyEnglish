<script setup lang="ts">
/** Replay / slow / stop buttons for the current sentence, with their shortcut keys. */
import { useI18n } from 'vue-i18n';
import ListeningKeyButton from './ListeningKeyButton.vue';

defineProps<{
  playing: boolean;
  replayKey: string;
  slowKey: string;
  stopKey: string;
}>();

const emit = defineEmits<{ replay: []; slow: []; stop: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="listening-audio-controls">
    <ListeningKeyButton
      icon="pi-replay"
      :label="t('practice.common.actions.replay')"
      :hint="replayKey"
      rounded
      @click="emit('replay')"
    />
    <ListeningKeyButton
      icon="pi-clock"
      :label="t('practice.listeningSession.audio.slow')"
      :hint="slowKey"
      severity="secondary"
      outlined
      rounded
      @click="emit('slow')"
    />
    <ListeningKeyButton
      v-if="playing"
      icon="pi-stop-circle"
      :label="t('practice.listeningSession.audio.stop')"
      :hint="stopKey"
      severity="secondary"
      text
      rounded
      @click="emit('stop')"
    />
  </div>
</template>

<style scoped>
.listening-audio-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}
</style>
