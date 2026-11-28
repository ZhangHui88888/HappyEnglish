<script setup lang="ts">
/**
 * A running vocabulary test: one question at a time, then the result. Everything lives in the
 * test's run (`acquireRun`), so a remount after a window resize continues where it was; the
 * run is released when the learner leaves the test's URL (exit, back, sidebar, another page).
 * The answers stay in localStorage for "continue".
 */
import { computed, onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { useSoundEffects } from 'src/composables/practice/sessions/useSoundEffects';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { ApiError } from 'src/services/api-client';
import { acquireRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { useVocabTestFormat } from 'src/pages/practice-page/vocab-test/useVocabTestFormat';
import VocabTestListenPrompt from './VocabTestListenPrompt.vue';
import VocabTestMissedWords from './VocabTestMissedWords.vue';
import VocabTestNotFound from './VocabTestNotFound.vue';
import VocabTestQuestionCard from './VocabTestQuestionCard.vue';
import VocabTestResult from './VocabTestResult.vue';
import { answeredCount } from './vocab-test-answers';
import { createVocabTestSession, vocabTestRunKey } from './vocab-test-run';

const props = defineProps<{ testId: number }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { exitSession } = usePracticeNavigation();
const { sectionLabel } = usePracticeLabels();
const { kindLabel } = useVocabTestFormat();
const sounds = useSoundEffects();

const runKey = vocabTestRunKey(props.testId);
const session = acquireRun(runKey, () => createVocabTestSession(props.testId));
const openedAt = route.fullPath;
const { answers, cursor, finishing, finishError, result, missedWords, audio, missed } = session;
const { data, loading, error, reload } = session.test;
const { status: audioStatus, errorCode: audioErrorCode, speechDown } = audio;
const { saved, saving, error: saveError } = missed;

const questions = computed(() => data.value?.questions ?? []);
const question = computed(() => questions.value[cursor.value]);
const total = computed(() => questions.value.length);
const answered = computed(() => answeredCount(questions.value, answers.value));
/** Every answer given but not sent (a reload after a failed finish): offer to submit. */
const allAnswered = computed(() => total.value > 0 && answered.value === total.value);
const isListening = computed(() => data.value?.test.kind === 'listening');
/** An id the server does not know: a retry cannot help. */
const notFound = computed(
  () => error.value instanceof ApiError && error.value.code === 'test_not_found',
);

/** Finished just now (with the missed words) or earlier (opened from the history). */
const finishedTest = computed(() => {
  const test = data.value?.test;
  return result.value?.test ?? (test?.finishedAt === undefined ? undefined : test);
});

const title = computed(() =>
  data.value ? kindLabel(data.value.test.kind) : sectionLabel('vocab-test'),
);
const progress = computed(() => {
  if (finishedTest.value) return 1;
  return total.value > 0 ? answered.value / total.value : 0;
});
const progressLabel = computed(() =>
  finishedTest.value || total.value === 0
    ? ''
    : `${String(answered.value)} / ${String(total.value)}`,
);

/** Unanswered questions after the current one, whose words are fetched ahead. */
const upcoming = computed(() =>
  questions.value
    .slice(cursor.value + 1)
    .filter((candidate) => answers.value[candidate.id] === undefined),
);

watch(
  question,
  (current) => {
    if (current && isListening.value && !finishedTest.value) {
      audio.autoPlay(current, upcoming.value);
    }
  },
  { immediate: true },
);

watch(result, (current, before) => {
  if (current && !before) sounds.complete();
});

function playCurrent(): void {
  if (question.value) void audio.play(question.value);
}

function leave(): void {
  releaseRun(runKey);
  exitSession('vocab-test');
}

// A layout switch re-creates this view without navigating and finds the run again; any
// navigation away from the test's URL (exit, back, sidebar, another page) releases it.
const stopWatchingLeave = router.afterEach((to, _from, failure) => {
  if (failure === undefined && to.fullPath !== openedAt) releaseRun(runKey);
});
onBeforeUnmount(stopWatchingLeave);
</script>

<template>
  <PracticeSessionShell
    :title="title"
    :progress="progress"
    :progress-label="progressLabel"
    @exit="leave"
  >
    <div class="vocab-test-session">
      <VocabTestNotFound v-if="notFound" />
      <PracticeAsyncState v-else :loading="loading" :error="error" @retry="reload">
        <template v-if="finishedTest">
          <VocabTestResult :test="finishedTest" @back="leave" />
          <VocabTestMissedWords
            v-if="missedWords"
            :words="missedWords"
            :saved="saved"
            :saving="saving"
            :error="saveError"
            @save="session.saveMissed"
            @dismiss="session.dismissMissed"
          />
          <p v-else class="vocab-test-session__note">{{ t('practice.test.result.missedLater') }}</p>
        </template>
        <PracticeAsyncState
          v-else
          :loading="finishing"
          :error="finishError"
          :empty="!question"
          @retry="session.finish"
        >
          <div v-if="allAnswered" class="vocab-test-session__submit" role="status">
            <p>{{ t('practice.test.session.allAnswered') }}</p>
            <Button
              icon="pi pi-check"
              :label="t('practice.test.session.submit')"
              @click="session.finish"
            />
          </div>
          <VocabTestQuestionCard
            v-if="question"
            :key="question.id"
            :question="question"
            :position="cursor + 1"
            :total="total"
            :chosen="answers[question.id]"
            :can-go-back="cursor > 0"
            @answer="session.answer"
            @previous="session.previous"
          >
            <VocabTestListenPrompt
              v-if="isListening"
              :status="audioStatus"
              :error-code="audioErrorCode"
              :speech-down="speechDown"
              @play="playCurrent"
            />
            <template v-else>
              <p class="vocab-test-session__instruction">
                {{ t('practice.test.session.readPrompt') }}
              </p>
              <p class="vocab-test-session__word" lang="en">{{ question.headword }}</p>
            </template>
          </VocabTestQuestionCard>
        </PracticeAsyncState>
      </PracticeAsyncState>
    </div>
  </PracticeSessionShell>
</template>

<style scoped>
.vocab-test-session {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  width: 100%;
  max-width: 56rem;
  margin: 0 auto;
  padding: 0.5rem 0 1.5rem;
}

.vocab-test-session__instruction {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.95rem;
}

.vocab-test-session__word {
  margin: 0;
  font-size: clamp(2rem, 7vw, 3rem);
  font-weight: 650;
  letter-spacing: 0.01em;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.vocab-test-session__note {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}

.vocab-test-session__submit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
  width: 100%;
  max-width: 40rem;
  margin: 0 auto;
  padding: 0.75rem 1rem;
  border: 1px solid var(--ui-accent);
  border-radius: 12px;
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.vocab-test-session__submit p {
  flex: 1 1 16rem;
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.5;
}
</style>
