<script setup lang="ts">
/**
 * Listening session (`/practice/session/listening`): marking, sentence dictation or continuous
 * playback of one material, or sentence dictation of the sentence mistake book (SPEC 6.12).
 * Composition only: the run, title, progress and exits come from `useListeningSession`.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import ListeningSessionContent from './ListeningSessionContent.vue';
import ListeningSessionToolbar from './ListeningSessionToolbar.vue';
import { useListeningSession } from './useListeningSession';

const { t } = useI18n();
const {
  run,
  runKey,
  title,
  titleDetail,
  progress,
  progressLabel,
  loading,
  error,
  empty,
  emptyText,
  retry,
  markActive,
  exit,
  backToListening,
  switchMode,
  practiseAgain,
} = useListeningSession();

/** Failed or empty: the only way on is back to the listening page. */
const stuck = computed(() => !loading.value && (error.value !== undefined || empty.value));
</script>

<template>
  <div class="listening-session" @pointerdown="markActive">
    <PracticeSessionShell
      :title="title"
      :title-detail="titleDetail"
      :progress="progress"
      :progress-label="progressLabel"
      pinned-bar
      @exit="exit"
    >
      <template v-if="run" #actions>
        <ListeningSessionToolbar :key="runKey" :run="run" @switch-mode="switchMode" />
      </template>
      <PracticeAsyncState
        :loading="loading"
        :error="error"
        :empty="empty"
        :empty-text="emptyText"
        @retry="retry"
      >
        <ListeningSessionContent
          v-if="run"
          :key="runKey"
          :run="run"
          @again="practiseAgain"
          @back="backToListening"
        />
      </PracticeAsyncState>
      <div v-if="stuck" class="listening-session__way-back">
        <Button
          icon="pi pi-arrow-left"
          severity="secondary"
          outlined
          :label="t('practice.listeningSession.backToListening')"
          @click="backToListening"
        />
      </div>
    </PracticeSessionShell>
  </div>
</template>

<style scoped>
/* The shell's bar stays in view; the content scrolls inside it (playback follows the audio). */
.listening-session {
  height: 100%;
}

.listening-session__way-back {
  display: flex;
  justify-content: center;
  padding-bottom: 1.5rem;
}
</style>
