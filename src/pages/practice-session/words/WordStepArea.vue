<script setup lang="ts">
/**
 * The body of a running word session: inline notices, the smart round, audio trouble, and the
 * current typed or choice step. A look back at the previous word replaces the step: only that
 * word is shown and played (it is read out when the look back opens), and the step comes back,
 * with its word read again, when the look back closes. When a control that had the focus goes
 * away (tap to enable sound, retry, skip, undo), the step takes the focus back.
 */
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DictionaryAccent } from 'src/models/learning';
import type { WordSessionMode } from 'src/models/practice';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import WordAudioNotice from './WordAudioNotice.vue';
import WordChoiceStep from './WordChoiceStep.vue';
import WordPreviousPanel from './WordPreviousPanel.vue';
import WordSessionNotices from './WordSessionNotices.vue';
import WordTypedStep from './WordTypedStep.vue';
import type { WordSessionController } from './word-session-controller';
import { injectAnswerInput } from './useWordSessionActions';
import { useWordStepView } from './useWordStepView';

const props = defineProps<{ controller: WordSessionController; previousOpen: boolean }>();
const emit = defineEmits<{ closePrevious: []; mode: [mode: WordSessionMode] }>();

const { t } = useI18n();
const store = usePracticePreferencesStore();
const { core, audio, pacing, learner, commands } = props.controller;
const view = useWordStepView(props.controller);
const { step, isChoice, display, accent, round, previous } = view;
const answerInput = injectAnswerInput();
const stage = useTemplateRef<HTMLElement>('stage');

/** The answer input, or the step's first button (a choice step), takes the focus back. */
function refocus(): void {
  void nextTick(() => {
    const button = stage.value?.querySelector<HTMLElement>('button:not(:disabled)') ?? null;
    (answerInput.value ?? button)?.focus({ preventScroll: true });
  });
}

/** Runs `action` of a control that disappears afterwards, then gives the focus to the step. */
const thenRefocus = (action: () => void) => (): void => {
  action();
  refocus();
};
const retryAudio = thenRefocus(() => audio.retry());
const skipWord = thenRefocus(() => commands.skipWord());
const undoKnown = thenRefocus(() => learner.undoKnown());

const scale = computed(() => ({ '--word-scale': String(display.value.fontScale) }));
const roundLabel = computed(() => (round.value ? t('practice.session.round', round.value) : ''));
const shownPrevious = computed(() => (props.previousOpen ? previous.value : undefined));
const canSkip = computed(() => step.value?.current.phase === 'answering');

/** Step the look back was opened on: closing it on that step reads the step's word again. */
let lookedBackOn = -1;
watch(
  shownPrevious,
  (entry) => {
    if (entry) {
      lookedBackOn = core.stepSerial.value;
      audio.playWord(entry.word, accent.value);
    } else if (lookedBackOn === core.stepSerial.value) {
      audio.resume();
    }
  },
  { flush: 'sync' },
);

function playPrevious(accent: DictionaryAccent): void {
  if (previous.value) audio.playWord(previous.value.word, accent);
}

function playPreviousExample(): void {
  if (previous.value) audio.playExample(previous.value.word);
}

function playWord(accent: DictionaryAccent): void {
  if (step.value) audio.playWord(step.value.word, accent);
}
</script>

<template>
  <div class="word-step-area" :style="scale">
    <WordSessionNotices
      :notice="learner.notice.value"
      :report-failed="core.reporter.failed.value"
      :unsaved="core.reporter.unsent.value"
      :study-mode="view.studyMode.value"
      :silent-modes="view.silentModes.value"
      @undo="undoKnown"
      @dismiss="learner.dismissNotice()"
      @study-off="store.update('display', { studyMode: false })"
      @mode="emit('mode', $event)"
    />
    <p v-if="roundLabel" class="word-step-area__round">{{ roundLabel }}</p>
    <WordPreviousPanel
      v-if="shownPrevious"
      :entry="shownPrevious"
      :accent="accent"
      :show-syllables="display.showSyllables"
      :show-example="display.showExample"
      @close="emit('closePrevious')"
      @play="playPrevious"
      @play-example="playPreviousExample"
    />
    <div v-if="step && !shownPrevious" ref="stage" class="word-step-area__stage">
      <WordAudioNotice
        :status="audio.status.value"
        :error-code="audio.errorCode.value"
        :can-skip="canSkip"
        @retry="retryAudio"
        @skip="skipWord"
      />
      <WordChoiceStep
        v-if="isChoice"
        :word="step.word"
        :step="step.current.item.step"
        :current="step.current"
        :display="display"
        :accent="accent"
        @choose="commands.choose($event)"
        @dont-know="commands.dontKnow()"
        @replay="audio.replay()"
        @play-example="audio.playExample()"
        @next="commands.next()"
        @play="playWord"
      />
      <WordTypedStep
        v-else
        :word="step.word"
        :step="step.current.item.step"
        :current="step.current"
        :input="core.input.value"
        :composing="core.composing.value"
        :answer-hidden="pacing.answerHidden.value"
        :study-mode="view.studyMode.value"
        :continuous-seconds="view.continuousSeconds.value"
        :display="display"
        :accent="accent"
        :focus-key="view.focusKey.value"
        @input="commands.type($event)"
        @compose="commands.compose($event)"
        @submit="commands.submit()"
        @replay="audio.replay()"
        @reveal="commands.dontKnow()"
        @play-example="audio.playExample()"
        @play="playWord"
      />
    </div>
  </div>
</template>

<style scoped>
.word-step-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.25rem;
  width: min(100%, 48rem);
  margin: 0 auto;
  padding: clamp(0.5rem, 4vh, 2.5rem) 0 1.5rem;
}

.word-step-area__round {
  margin: 0;
  padding: 0.2rem 0.75rem;
  border-radius: 999px;
  background: var(--white-opacity-6);
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.word-step-area__stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  width: 100%;
  padding: 0.5rem;
}
</style>
