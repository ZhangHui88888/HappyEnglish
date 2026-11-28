<script setup lang="ts">
/**
 * Marking (标记式精听, SPEC 6.12): listen, rate the sentence got it / fuzzy / lost (keys 1–3),
 * then the English text and its source are revealed; Enter moves on. Tab replays, Alt plays
 * slowly (SPEC 6.11, scope `marking`).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import type { ComprehensionRating } from 'src/models/practice-listening';
import ListeningAudioControls from './ListeningAudioControls.vue';
import ListeningAudioNotice from './ListeningAudioNotice.vue';
import ListeningKeyButton from './ListeningKeyButton.vue';
import ListeningRatingCards from './ListeningRatingCards.vue';
import ListeningRevealText from './ListeningRevealText.vue';
import ListeningSentenceHeading from './ListeningSentenceHeading.vue';
import type { ListeningRun } from './listening-run';
import { useShortcutLabel } from './listening-shortcut-hints';
import { useStageActions } from './useStageActions';

const props = defineProps<{ run: ListeningRun }>();

const { t } = useI18n();
const keyOf = useShortcutLabel();
const { current, phase } = props.run.core;
const { isPlaying, issue, errorCode } = props.run.audio;
const { busy } = props.run.answers;
const { replay, slow, stop, errorText } = useStageActions(props.run);

const revealed = computed(() => phase.value === 'revealed');
const selected = computed(() => (revealed.value ? current.value?.rating : undefined));
const lastRating = computed(() => {
  const rating = current.value?.rating;
  return !revealed.value && rating
    ? t('practice.listeningSession.marking.lastRating', {
        rating: t(`practice.common.ratings.${rating}`),
      })
    : '';
});

const rate = (rating: ComprehensionRating): void => void props.run.answers.rate(rating);
const next = (): void => props.run.next();

usePracticeShortcuts('marking', {
  'marking.replay': replay,
  'marking.slow': slow,
  'marking.rate1': () => rate('understood'),
  'marking.rate2': () => rate('fuzzy'),
  'marking.rate3': () => rate('lost'),
  'marking.next': () => {
    if (revealed.value) next();
  },
});
</script>

<template>
  <section v-if="current" class="listening-stage">
    <ListeningAudioNotice :issue="issue" :error-code="errorCode" @retry="replay" @skip="next" />
    <ListeningSentenceHeading
      :ordinal="current.ordinal"
      :prompt="t('practice.listeningSession.marking.prompt')"
    />
    <ListeningAudioControls
      :playing="isPlaying"
      :replay-key="keyOf('marking.replay')"
      :slow-key="keyOf('marking.slow')"
      stop-key=""
      @replay="replay"
      @slow="slow"
      @stop="stop"
    />
    <ListeningRatingCards :selected="selected" :disabled="busy" @rate="rate" />
    <p v-if="lastRating" class="listening-stage__hint">{{ lastRating }}</p>
    <p v-if="errorText" class="listening-stage__error" role="alert">{{ errorText }}</p>
    <template v-if="revealed">
      <ListeningRevealText :text="current.textEn" :source="current.textZh" @lookup="stop" />
      <div class="listening-stage__actions">
        <ListeningKeyButton
          icon="pi-arrow-right"
          :label="t('practice.common.actions.next')"
          :hint="keyOf('marking.next')"
          @click="next"
        />
      </div>
    </template>
  </section>
</template>

<style scoped src="./listening-stage.css"></style>
