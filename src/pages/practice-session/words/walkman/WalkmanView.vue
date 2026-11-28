<script setup lang="ts">
/**
 * Walkman (passive listening, SPEC 6.9): plays the session's words one after another and
 * shows each with its syllables and IPA, the meaning behind a toggle. Rendered by the word
 * session view for sessions in mode `walkman`; owns its run (`walkman:<sessionId>`), reporter,
 * timer and audio, and emits `exit` after releasing them. Its mode switcher starts the same
 * words in another mode, like the other word sessions (SPEC 6.9).
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { WordSessionMode, WordSessionState } from 'src/models/practice';
import { practiceErrorKey } from 'src/services/practice-error';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import PracticeSettingsDialog from '../../shared/settings/PracticeSettingsDialog.vue';
import type { PracticeSettingsField } from '../../shared/settings/settings-scope';
import WordModeMenu from '../WordModeMenu.vue';
import { unavailableModes } from '../word-session-requests';
import { useModeSwitch, useSessionReplace } from '../useWordSessionSwitch';
import WalkmanControls from './WalkmanControls.vue';
import WalkmanNotice from './WalkmanNotice.vue';
import WalkmanOptions from './WalkmanOptions.vue';
import WalkmanWord from './WalkmanWord.vue';
import { useWalkmanRun } from './useWalkmanRun';

const props = defineProps<{ state: WordSessionState }>();
const emit = defineEmits<{ exit: [] }>();

/** The settings the walkman uses; its loop and gap sit under the player. */
const WALKMAN_SETTINGS: readonly PracticeSettingsField[] = [
  'answer.playRate',
  'answer.playCount',
  'sound.accent',
  'sound.completeSound',
  'sound.volume',
  'display.fontScale',
  'review',
  'shortcuts',
];

const { t } = useI18n();
const labels = usePracticeLabels();
const store = usePracticePreferencesStore();
const { run, exit } = useWalkmanRun(props.state, () => emit('exit'));
const unavailable = unavailableModes(props.state);
const switchError = ref<unknown>(null);
const replace = useSessionReplace(run.saveProgress, (error) => {
  switchError.value = error;
});
const startMode = useModeSwitch(props.state, replace);
const switchErrorText = computed(() =>
  switchError.value === null ? '' : t(practiceErrorKey(switchError.value)),
);

function switchMode(mode: WordSessionMode): void {
  switchError.value = null;
  startMode(mode);
}
const {
  index,
  status,
  errorCode,
  ttsDown,
  immersive,
  settingsOpen,
  favoriteSaving,
  favoriteError,
} = run;
const total = run.words.length;

const word = computed(() => run.words[index.value]);
const running = computed(() => status.value === 'playing' || status.value === 'waiting');
const favorite = computed(() => (word.value ? run.isFavorite(word.value) : false));
const title = computed(
  () => `${labels.sessionTitle(props.state.session)} · ${labels.modeLabel('walkman')}`,
);
const progress = computed(() => (total === 0 ? 0 : (index.value + 1) / total));
const progressLabel = computed(() => (total === 0 ? '' : `${index.value + 1} / ${total}`));
const scaleStyle = computed(() => ({
  '--walkman-scale': String(store.preferences.display.fontScale),
}));
const immersiveButton = computed(() =>
  immersive.value
    ? { icon: 'pi pi-window-minimize', label: t('practice.settings.walkman.leaveImmersive') }
    : { icon: 'pi pi-window-maximize', label: t('practice.settings.walkman.immersive') },
);

usePracticeShortcuts(
  'walkman',
  {
    'walkman.previous': run.previous,
    'walkman.next': run.next,
    'walkman.pause': run.togglePause,
    'walkman.favorite': run.toggleFavorite,
  },
  { enabled: computed(() => !settingsOpen.value) },
);
</script>

<template>
  <PracticeSessionShell
    v-model:immersive="immersive"
    class="practice-controls"
    :title="title"
    :progress="progress"
    :progress-label="progressLabel"
    @exit="exit"
  >
    <template #actions>
      <WordModeMenu
        mode="walkman"
        :unavailable="unavailable"
        :busy="replace.busy.value"
        @select="switchMode"
      />
      <Button
        class="walkman-view__settings"
        icon="pi pi-cog"
        severity="secondary"
        text
        rounded
        :aria-label="t('practice.settings.title')"
        @click="settingsOpen = true"
      />
      <Button
        class="walkman-view__immersive"
        :icon="immersiveButton.icon"
        severity="secondary"
        text
        rounded
        :aria-label="immersiveButton.label"
        :aria-pressed="immersive"
        @click="immersive = !immersive"
      />
    </template>
    <PracticeAsyncState
      :loading="false"
      :empty="total === 0"
      :empty-text="t('practice.settings.walkman.empty')"
    >
      <div class="walkman-view" :style="scaleStyle">
        <p v-if="ttsDown" class="walkman-view__banner" role="status">
          {{ t('practice.apiErrors.tts_unavailable') }}
        </p>
        <p v-if="switchErrorText" class="walkman-view__error" role="alert">
          {{ switchErrorText }}
        </p>
        <WalkmanWord v-if="word" :word="word" />
        <WalkmanNotice
          :status="status"
          :error-code="errorCode"
          :total="total"
          @resume="run.togglePause"
          @restart="run.restart"
          @exit="exit"
        />
        <WalkmanControls
          :running="running"
          :favorite="favorite"
          :saving="favoriteSaving"
          :favorite-error="favoriteError"
          @previous="run.previous"
          @toggle="run.togglePause"
          @next="run.next"
          @favorite="run.toggleFavorite"
        />
      </div>
    </PracticeAsyncState>
    <PracticeSettingsDialog v-model:visible="settingsOpen" :fields="WALKMAN_SETTINGS" />
    <template #footer>
      <WalkmanOptions />
    </template>
  </PracticeSessionShell>
</template>

<style scoped src="../../shared/settings/practice-controls.css"></style>

<style scoped>
.walkman-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  max-width: 44rem;
  margin: 0 auto;
  padding: clamp(1rem, 6vh, 3.5rem) 0 1.5rem;
}

.walkman-view__banner {
  width: 100%;
  margin: 0;
  padding: 0.6rem 0.9rem;
  border-radius: 0.6rem;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.85rem;
  line-height: 1.45;
  text-align: center;
}

.walkman-view__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.9rem;
  text-align: center;
}
</style>
