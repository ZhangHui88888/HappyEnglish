<script setup lang="ts">
/**
 * The word practice session at `/practice/session/words?session=<id>` (SPEC 6.9–6.11). Loads the
 * session into its run (which survives the view being re-created by a layout switch) and shows
 * the running session, or the walkman for walkman sessions; a missing session offers a way back.
 */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import WalkmanView from './walkman/WalkmanView.vue';
import WordSessionScreen from './WordSessionScreen.vue';
import { useWordSessionRun } from './useWordSessionRun';

const { t } = useI18n();
const { resource, controller, isWalkman, immersive, exit } = useWordSessionRun();
const { data, loading, error, reload } = resource;
</script>

<template>
  <PracticeAsyncState :loading="loading" :error="error" @retry="reload">
    <WalkmanView v-if="isWalkman && data" :state="data" @exit="exit" />
    <WordSessionScreen
      v-else-if="controller"
      v-model:immersive="immersive"
      :controller="controller"
      @exit="exit"
    />
  </PracticeAsyncState>
  <div v-if="error" class="word-session-view__back">
    <Button
      icon="pi pi-arrow-left"
      severity="secondary"
      outlined
      :label="t('practice.common.actions.back')"
      @click="exit"
    />
  </div>
</template>

<style scoped>
.word-session-view__back {
  display: flex;
  justify-content: center;
  padding-bottom: 2rem;
}
</style>
