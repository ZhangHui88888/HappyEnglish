<script setup lang="ts">
/**
 * One typing run: the session shell (exit, pause / finish, progress), the loading, error and
 * empty states of the source (nothing to type, or a material that is gone: a way back instead
 * of a useless retry), the board of the run's mode and, once the run is over, the result, which
 * is stored exactly once.
 */
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import {
  usePracticeNavigation,
  type TypingTarget,
} from 'src/composables/practice/shared/usePracticeNavigation';
import { ApiError } from 'src/services/api-client';
import { practiceErrorKey } from 'src/services/practice-error';
import TypingNormalBoard from './TypingNormalBoard.vue';
import TypingResultPanel from './TypingResultPanel.vue';
import WordRainBoard from './WordRainBoard.vue';
import { isMaterialEmpty } from './typing-material';
import { useTypingProgress } from './typing-progress';
import { acquireTypingRun, releaseTypingRun } from './typing-run';

const props = defineProps<{ target: TypingTarget }>();

const EMPTY_KEYS: Record<TypingTarget['source'], string> = {
  errors: 'practice.typing.session.emptyErrors',
  custom: 'practice.typing.session.emptyCustom',
  chapter: 'practice.typing.session.emptyText',
  material: 'practice.typing.session.emptyText',
};

const { t } = useI18n();
const route = useRoute();
const { typingSourceName } = usePracticeLabels();
const { exitSession } = usePracticeNavigation();

const run = shallowRef(acquireTypingRun(props.target));
/** A layout switch re-creates this view on the same URL; leaving the URL ends the run. */
const openedAt = route.fullPath;
const { progress, label: progressLabel } = useTypingProgress(run);

const loading = computed(() => run.value.material.loading.value);
const failure = computed(() => run.value.material.error.value);
/** A deleted material or book does not come back by retrying. */
const sourceGone = computed(
  () =>
    failure.value instanceof ApiError &&
    (failure.value.code === 'material_not_found' || failure.value.code === 'book_not_found'),
);
const loadError = computed(() => (sourceGone.value ? undefined : failure.value));
const material = computed(() => run.value.material.data.value);
const empty = computed(
  () =>
    sourceGone.value ||
    (material.value !== undefined && isMaterialEmpty(material.value, props.target.mode)),
);
const emptyText = computed(() =>
  sourceGone.value ? t(practiceErrorKey(failure.value)) : t(EMPTY_KEYS[props.target.source]),
);
const result = computed(() => run.value.result.value);
const saveState = computed(() => run.value.saveState.value);
const saveError = computed(() => run.value.saveError.value);
const shortened = computed(() => material.value?.text.shortened ?? false);
const paused = computed(() => run.value.pauses.value.includes('user'));
const playing = computed(
  () =>
    material.value !== undefined &&
    !empty.value &&
    !result.value &&
    !run.value.pauses.value.includes('start'),
);
const pauseLabel = computed(() =>
  paused.value ? t('practice.typing.session.resume') : t('practice.common.actions.pause'),
);
const pauseIcon = computed(() => (paused.value ? 'pi pi-play' : 'pi pi-pause'));

const title = computed(() =>
  material.value ? typingSourceName(material.value.source) : t('practice.typing.title'),
);

watch(
  [result, title],
  ([finished, name]) => {
    if (finished) void run.value.save(name);
  },
  { immediate: true },
);

function exit(): void {
  releaseTypingRun(props.target);
  exitSession('typing');
}

function again(): void {
  releaseTypingRun(props.target);
  run.value = acquireTypingRun(props.target);
}

onBeforeUnmount(() => {
  if (route.fullPath !== openedAt) releaseTypingRun(props.target);
});
</script>

<template>
  <PracticeSessionShell
    :title="title"
    :progress="progress"
    :progress-label="progressLabel"
    @exit="exit"
  >
    <template v-if="playing" #actions>
      <Button
        v-tooltip.bottom="pauseLabel"
        :icon="pauseIcon"
        :aria-label="pauseLabel"
        text
        rounded
        severity="secondary"
        @click="run.togglePause()"
      />
      <Button
        v-tooltip.bottom="t('practice.typing.session.finish')"
        icon="pi pi-flag"
        :aria-label="t('practice.typing.session.finish')"
        text
        rounded
        severity="secondary"
        @click="run.finish()"
      />
    </template>
    <div class="typing-session">
      <PracticeAsyncState
        :loading="loading"
        :error="loadError"
        :empty="empty"
        :empty-text="emptyText"
        @retry="run.material.reload()"
      >
        <TypingResultPanel
          v-if="result"
          :result="result"
          :save-state="saveState"
          :save-error="saveError"
          @again="again"
          @back="exit"
          @retry="run.save(title)"
        />
        <TypingNormalBoard
          v-else-if="run.normal"
          :run="run"
          :controller="run.normal"
          :shortened="shortened"
        />
        <WordRainBoard v-else-if="run.rain" :run="run" :controller="run.rain" />
      </PracticeAsyncState>
      <div v-if="empty" class="typing-session__way-back">
        <Button icon="pi pi-arrow-left" :label="t('practice.common.actions.back')" @click="exit" />
      </div>
    </div>
  </PracticeSessionShell>
</template>

<style scoped>
.typing-session {
  width: 100%;
  max-width: 56rem;
  margin: 0 auto;
}

.typing-session__way-back {
  display: flex;
  justify-content: center;
  padding-bottom: 1.5rem;
}
</style>
