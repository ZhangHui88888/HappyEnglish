<script setup lang="ts">
/** Transport and display controls of continuous playback (scope `playback`: Alt, ↑, ↓). */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import ListeningKeyButton from './ListeningKeyButton.vue';
import type { ListeningPlayback } from './listening-playback';
import { useShortcutLabel } from './listening-shortcut-hints';
import ListeningSourceToggle from './ListeningSourceToggle.vue';

const props = defineProps<{ playback: ListeningPlayback; hasSource: boolean }>();

const { t } = useI18n();
const keyOf = useShortcutLabel();
const { playing, loopOne, showEnglish } = props.playback;

const playButton = computed(() =>
  playing.value
    ? { icon: 'pi-pause', label: t('practice.common.actions.pause') }
    : { icon: 'pi-play', label: t('practice.common.actions.play') },
);
const englishButton = computed(() =>
  showEnglish.value
    ? { icon: 'pi pi-eye-slash', label: t('practice.listeningSession.playback.hideEnglish') }
    : { icon: 'pi pi-eye', label: t('practice.listeningSession.playback.showEnglish') },
);

function toggleLoop(): void {
  loopOne.value = !loopOne.value;
}

function toggleEnglish(): void {
  showEnglish.value = !showEnglish.value;
}
</script>

<template>
  <div class="listening-playback-controls">
    <div class="listening-playback-controls__transport">
      <ListeningKeyButton
        icon="pi-step-backward"
        :label="t('practice.common.actions.previous')"
        :hint="keyOf('playback.previous')"
        severity="secondary"
        text
        @click="playback.step(-1)"
      />
      <ListeningKeyButton
        :icon="playButton.icon"
        :label="playButton.label"
        :hint="keyOf('playback.pause')"
        rounded
        @click="playback.toggle()"
      />
      <ListeningKeyButton
        icon="pi-step-forward"
        :label="t('practice.common.actions.next')"
        :hint="keyOf('playback.next')"
        severity="secondary"
        text
        @click="playback.step(1)"
      />
    </div>
    <div class="listening-playback-controls__display">
      <Button
        icon="pi pi-replay"
        :label="t('practice.listeningSession.playback.loopOne')"
        :aria-pressed="loopOne"
        :outlined="!loopOne"
        severity="secondary"
        size="small"
        @click="toggleLoop"
      />
      <Button
        :icon="englishButton.icon"
        :label="englishButton.label"
        severity="secondary"
        size="small"
        text
        @click="toggleEnglish"
      />
      <ListeningSourceToggle v-if="hasSource" />
    </div>
  </div>
</template>

<style scoped>
.listening-playback-controls {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg);
}

.listening-playback-controls__transport,
.listening-playback-controls__display {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
}
</style>
