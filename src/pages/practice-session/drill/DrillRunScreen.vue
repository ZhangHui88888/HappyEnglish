<script setup lang="ts">
/**
 * A running drill inside the session shell: the item's audio, the answer input (SPEC 6.9
 * contract), the reveal and, after the last item, the summary. All state is in the run.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import { useConfirm } from 'primevue/useconfirm';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { DrillType } from 'src/services/practice/drills/drill-types';
import { acquireRun, releaseRun } from 'src/services/practice/shared/active-runs';
import PracticeSettingsDialog from '../shared/settings/PracticeSettingsDialog.vue';
import { createDrillRun, drillRunKey } from './drill-run';
import DrillPrompt from './DrillPrompt.vue';
import DrillReveal from './DrillReveal.vue';
import DrillSummary from './DrillSummary.vue';

const props = defineProps<{ type: DrillType; count: number; seed?: number | undefined }>();

/** SPEC 6.9: no name, no autocorrection, never inside a submitting form. */
const ANSWER_INPUT_ATTRIBUTES = {
  type: 'text',
  lang: 'en',
  autocomplete: 'off',
  autocapitalize: 'off',
  autocorrect: 'off',
  spellcheck: 'false',
} as const;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const navigation = usePracticeNavigation();

const title = computed(() => t(`practice.drills.types.${props.type}.name`));
const runKey = drillRunKey(props.type, props.count, props.seed);
const run = acquireRun(runKey, () =>
  createDrillRun({
    type: props.type,
    count: props.count,
    title: title.value,
    ...(props.seed === undefined ? {} : { seed: props.seed }),
  }),
);
const { phase, input, current, results, items, audio, audioError, ttsDown } = run;
const { summary, activeMs, saveState, saveError, retrySave } = run;
const openedAt = route.fullPath;

const answerInput = ref<HTMLInputElement | null>(null);
const composing = ref(false);
const settingsOpen = ref(false);
/** The settings dialog is mounted on first use only. */
const settingsUsed = ref(false);

const progress = computed(() => results.value.length / Math.max(items.value.length, 1));
const progressLabel = computed(() => `${results.value.length} / ${items.value.length}`);
const lastResult = computed(() => results.value.at(-1));
const isLast = computed(() => results.value.length >= items.value.length);
const inputClass = computed(() =>
  phase.value === 'revealed' && lastResult.value
    ? `drill-run__input--${lastResult.value.outcome}`
    : '',
);

function focusAnswer(): void {
  void nextTick(() => answerInput.value?.focus());
}

function onInput(event: Event): void {
  input.value = (event.target as HTMLInputElement).value;
  if (!composing.value) run.typed();
}

function onCompositionEnd(): void {
  composing.value = false;
  run.typed();
}

function replay(): void {
  run.markActive();
  void run.play();
}

/** Enter: submit while answering, next item once revealed. */
function submitOrNext(): void {
  if (phase.value === 'revealed') run.next();
  else run.submit();
}

/** ArrowDown: "I don't know" while answering, next item once revealed. */
function giveUpOrNext(): void {
  if (phase.value === 'revealed') run.next();
  else run.giveUp();
}

function openSettings(): void {
  settingsUsed.value = true;
  settingsOpen.value = true;
}

function leave(): void {
  navigation.exitSession('drills');
}

function exit(): void {
  if (phase.value === 'finished' || results.value.length === 0) {
    leave();
    return;
  }
  confirm.require({
    group: 'practice',
    defaultFocus: 'reject',
    header: t('practice.drills.session.leaveTitle'),
    message: t('practice.drills.session.leaveMessage'),
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: t('practice.common.actions.cancel'), severity: 'secondary' },
    acceptProps: { label: t('practice.drills.session.leave') },
    accept: leave,
  });
}

usePracticeShortcuts(
  'word',
  { 'word.replay': replay, 'word.submit': submitOrNext, 'word.skip': giveUpOrNext },
  { enabled: computed(() => phase.value !== 'finished' && !settingsOpen.value), answerInput },
);

// A layout switch re-creates this view without navigating and must find the run again;
// navigating away from this URL (exit, back, another page) ends the run, unsaved answers too.
const removeLeaveHook = router.afterEach((to, _from, failure) => {
  if (!failure && to.fullPath !== openedAt) releaseRun(runKey);
});

watch([phase, current], ([nextPhase]) => {
  if (nextPhase === 'answering') focusAnswer();
});
// The settings dialog gives the focus back to its gear button; the answer is where it belongs.
watch(settingsOpen, (open) => {
  if (!open) focusAnswer();
});
onMounted(focusAnswer);
onBeforeUnmount(removeLeaveHook);
</script>

<template>
  <PracticeSessionShell
    :title="title"
    :progress="progress"
    :progress-label="progressLabel"
    @exit="exit"
  >
    <template #actions>
      <Button
        icon="pi pi-cog"
        text
        rounded
        severity="secondary"
        :aria-label="t('practice.settings.title')"
        @click="openSettings"
      />
    </template>
    <DrillSummary
      v-if="phase === 'finished'"
      :summary="summary"
      :active-ms="activeMs"
      :save-state="saveState"
      :save-error="saveError"
      @retry-save="retrySave"
      @restart="run.restart"
      @back="leave"
    />
    <div v-else class="drill-run">
      <p v-if="ttsDown" class="drill-run__banner" role="alert">
        {{ t('practice.apiErrors.tts_unavailable') }}
      </p>
      <DrillPrompt
        :hint="current?.hint"
        :audio="audio"
        :error-code="audioError"
        :can-skip="phase === 'answering'"
        @play="replay"
        @skip="run.skip"
      />
      <input
        ref="answerInput"
        v-bind="ANSWER_INPUT_ATTRIBUTES"
        class="drill-run__input"
        :class="inputClass"
        :value="input"
        :readonly="phase !== 'answering'"
        :placeholder="t('practice.drills.session.placeholder')"
        :aria-label="t('practice.common.labels.yourAnswer')"
        @input="onInput"
        @compositionstart="composing = true"
        @compositionend="onCompositionEnd"
      />
      <p v-if="composing" class="drill-run__ime" role="status">
        {{ t('practice.drills.session.imeHint') }}
      </p>
      <div v-if="phase === 'answering'" class="drill-run__actions">
        <Button
          severity="secondary"
          outlined
          :label="t('practice.drills.session.dontKnow')"
          @click="run.giveUp"
        />
        <Button
          icon="pi pi-check"
          :label="t('practice.common.actions.submit')"
          :disabled="input.trim() === ''"
          @click="run.submit"
        />
      </div>
      <DrillReveal v-else-if="lastResult" :result="lastResult" :last="isLast" @next="run.next" />
    </div>
    <PracticeSettingsDialog
      v-if="settingsUsed"
      v-model:visible="settingsOpen"
      tab="answer"
      :fields="[
        'answer.autoSubmit',
        'answer.playRate',
        'answer.playCount',
        'sound.accent',
        'sound.keySound',
        'sound.resultSound',
        'sound.completeSound',
        'sound.volume',
        'shortcuts',
      ]"
    />
  </PracticeSessionShell>
</template>

<style scoped>
.drill-run {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
  width: 100%;
  max-width: 36rem;
  margin: 0 auto;
  padding: 1rem 0 2rem;
}

.drill-run__banner {
  width: 100%;
  margin: 0;
  padding: 0.6rem 0.85rem;
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.85rem;
  line-height: 1.5;
}

.drill-run__input {
  width: 100%;
  padding: 0.55rem 0.25rem;
  border: 0;
  border-bottom: 2px solid var(--ui-border);
  border-radius: 0;
  background: transparent;
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 1.6rem;
  font-variant-numeric: tabular-nums;
  text-align: center;
  transition: border-color 160ms ease;
}

.drill-run__input::placeholder {
  color: var(--ui-muted);
  font-size: 1.1rem;
}

.drill-run__input:focus {
  border-bottom-color: var(--ui-accent);
}

.drill-run__input--correct,
.drill-run__input--correct:focus {
  border-bottom-color: var(--color-success);
  color: var(--color-success);
}

.drill-run__input--wrong,
.drill-run__input--wrong:focus {
  border-bottom-color: var(--color-danger);
  color: var(--color-danger);
}

.drill-run__ime {
  margin: 0;
  color: var(--color-warning-200);
  font-size: 0.82rem;
  text-align: center;
}

.drill-run__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
}

@media (prefers-reduced-motion: reduce) {
  .drill-run__input {
    transition: none;
  }
}
</style>
