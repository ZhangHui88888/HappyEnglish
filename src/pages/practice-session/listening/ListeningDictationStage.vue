<script setup lang="ts">
/**
 * Sentence dictation (单句听写, SPEC 6.12): listen, type the sentence (names of the material are
 * offered as hints), submit, read the word diff; "count it as right", try again, previous / next.
 * Shortcuts of scope `sentence` work inside the answer box: ↑ previous, ↓ submit or next, Tab
 * replay, Alt pause — except that ↑ / ↓ move the caret while a typed answer needs them.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import ListeningAudioControls from './ListeningAudioControls.vue';
import ListeningAudioNotice from './ListeningAudioNotice.vue';
import ListeningDictationInput from './ListeningDictationInput.vue';
import ListeningDiffView from './ListeningDiffView.vue';
import ListeningKeyButton from './ListeningKeyButton.vue';
import ListeningRevealText from './ListeningRevealText.vue';
import ListeningSentenceHeading from './ListeningSentenceHeading.vue';
import type { ListeningRun } from './listening-run';
import { nameHints } from './listening-sentences';
import { useShortcutCombo, useShortcutLabel } from './listening-shortcut-hints';
import { useStageActions } from './useStageActions';

const props = defineProps<{ run: ListeningRun }>();

/** What the answer box exposes (its `.vue` type is not visible to every type-aware tool). */
interface AnswerInputExposed {
  focus: () => void;
}

/** Keys that move the caret of a multi-line answer. */
const CARET_KEYS = new Set(['ArrowUp', 'ArrowDown']);

const { t } = useI18n();
const keyOf = useShortcutLabel();
const comboOf = useShortcutCombo();
const { current, phase, cursor } = props.run.core;
const { isPlaying, issue, errorCode } = props.run.audio;
const { busy, draft, result, accepted } = props.run.answers;
const { names } = props.run;
const { replay, slow, stop, errorText } = useStageActions(props.run);
const answerBox = ref<HTMLElement | null>(null);
const input = ref<AnswerInputExposed | null>(null);

const revealed = computed(() => phase.value === 'revealed');
const hints = computed(() =>
  current.value && !revealed.value ? nameHints(current.value.textEn, names.value) : [],
);
const primary = computed(() =>
  revealed.value
    ? { icon: 'pi-arrow-down', label: t('practice.common.actions.next') }
    : { icon: 'pi-check', label: t('practice.common.actions.submit') },
);

const previous = (): void => props.run.previous();

function submitOrNext(): void {
  if (revealed.value) props.run.next();
  else void props.run.answers.submit();
}

/** The answer box's text area, when it has the focus. */
function focusedField(): HTMLTextAreaElement | null {
  const field = answerBox.value?.querySelector('textarea') ?? null;
  return field !== null && document.activeElement === field ? field : null;
}

/**
 * Whether an action bound to ↑ / ↓ may fire now. In the focused answer box with a typed,
 * unrevealed answer the arrows move the caret: ↑ never leaves the sentence (that would throw the
 * answer away), ↓ submits only with the caret at the very end of the text.
 */
function arrowFires(actionId: string, atEnd: boolean): boolean {
  const field = focusedField();
  const typing = field !== null && !revealed.value && draft.value.trim() !== '';
  if (!typing || !CARET_KEYS.has(comboOf(actionId))) return true;
  const end = field.value.length;
  return atEnd && field.selectionStart === end && field.selectionEnd === end;
}

/** An action without a handler is left to the browser: the arrows' handlers come and go. */
const shortcutHandlers: Partial<Record<string, () => void>> = {
  get 'sentence.previous'() {
    return arrowFires('sentence.previous', false) ? previous : undefined;
  },
  get 'sentence.submitNext'() {
    return arrowFires('sentence.submitNext', true) ? submitOrNext : undefined;
  },
  'sentence.replay': replay,
  'sentence.pause': () => props.run.audio.toggle(),
};

usePracticeShortcuts('sentence', shortcutHandlers, { answerInput: answerBox });

const focusInput = (): void => input.value?.focus();
onMounted(focusInput);
watch([cursor, phase], () => void nextTick(focusInput));
</script>

<template>
  <section v-if="current" class="listening-stage">
    <ListeningAudioNotice
      :issue="issue"
      :error-code="errorCode"
      @retry="replay"
      @skip="run.next()"
    />
    <ListeningSentenceHeading
      :ordinal="current.ordinal"
      :prompt="t('practice.listeningSession.dictation.prompt')"
      :material-title="current.materialTitle"
    />
    <ListeningAudioControls
      :playing="isPlaying"
      :replay-key="keyOf('sentence.replay')"
      slow-key=""
      :stop-key="keyOf('sentence.pause')"
      @replay="replay"
      @slow="slow"
      @stop="stop"
    />
    <div v-if="hints.length > 0" class="listening-names">
      <span class="listening-names__label">{{
        t('practice.listeningSession.dictation.names')
      }}</span>
      <span v-for="hint in hints" :key="hint" class="listening-names__chip" lang="en">
        {{ hint }}
      </span>
    </div>
    <div ref="answerBox">
      <ListeningDictationInput
        ref="input"
        v-model="draft"
        :readonly="revealed || busy"
        @enter="submitOrNext"
      />
    </div>
    <p v-if="errorText" class="listening-stage__error" role="alert">{{ errorText }}</p>
    <template v-if="revealed && result">
      <ListeningDiffView
        :diff="result.diff"
        :accepted="accepted"
        :busy="busy"
        @accept="run.answers.accept()"
      />
      <ListeningRevealText :text="current.textEn" :source="current.textZh" @lookup="stop" />
    </template>
    <div class="listening-stage__actions">
      <ListeningKeyButton
        icon="pi-arrow-up"
        :label="t('practice.common.actions.previous')"
        :hint="keyOf('sentence.previous')"
        :disabled="cursor === 0"
        severity="secondary"
        text
        @click="previous"
      />
      <ListeningKeyButton
        v-if="revealed"
        icon="pi-refresh"
        :label="t('practice.listeningSession.dictation.tryAgain')"
        severity="secondary"
        outlined
        @click="run.retryCurrent()"
      />
      <ListeningKeyButton
        :icon="primary.icon"
        :label="primary.label"
        :hint="keyOf('sentence.submitNext')"
        :disabled="busy"
        @click="submitOrNext"
      />
    </div>
  </section>
</template>

<style scoped src="./listening-stage.css"></style>

<style scoped>
.listening-names {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  font-size: 0.85rem;
}

.listening-names__label {
  color: var(--ui-muted);
}

.listening-names__chip {
  padding: 0.1rem 0.55rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: rgb(var(--ui-accent-rgb) / 15%);
}
</style>
