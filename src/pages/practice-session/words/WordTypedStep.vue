<script setup lang="ts">
/**
 * A typed step (SPEC 6.9): dictation (hear → type) or recall (meaning → type). Shows the prompt
 * as the input's placeholder, the hints of the display preferences, the blanked example, the
 * IME hint, and after the answer the reveal panel; under forced correction it asks for the
 * right spelling.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DictionaryAccent } from 'src/models/learning';
import type { PracticeWord, WordStepMode } from 'src/models/practice';
import type { PracticeDisplayPreferences } from 'src/models/practice-preferences';
import type { CurrentStep } from 'src/services/practice/sessions/word-session-types';
import WordAnswerInput from './WordAnswerInput.vue';
import WordExampleLine from './WordExampleLine.vue';
import WordRevealPanel from './WordRevealPanel.vue';
import WordSenseList from './WordSenseList.vue';
import WordStepTools from './WordStepTools.vue';

const props = defineProps<{
  word: PracticeWord;
  step: WordStepMode;
  current: CurrentStep;
  input: string;
  composing: boolean;
  answerHidden: boolean;
  studyMode: boolean;
  /** Seconds continuous dictation waits after the audio; 0 when it is off. */
  continuousSeconds: number;
  display: PracticeDisplayPreferences;
  accent: DictionaryAccent;
  focusKey: string;
}>();
const emit = defineEmits<{
  input: [value: string];
  compose: [composing: boolean];
  submit: [];
  replay: [];
  reveal: [];
  playExample: [];
  play: [accent: DictionaryAccent];
}>();

const { t } = useI18n();

/** Senses shown as the meaning hint. */
const MEANING_LINES = 3;

const phase = computed(() => props.current.phase);
const answering = computed(() => phase.value === 'answering');
const typing = computed(() => answering.value || phase.value === 'correcting');
const revealed = computed(
  () => !typing.value || (phase.value === 'correcting' && !props.answerHidden),
);
const prompt = computed(() =>
  t(
    props.step === 'recall'
      ? 'practice.session.prompts.recall'
      : 'practice.session.prompts.dictation',
  ),
);
const tone = computed(() => {
  if (phase.value === 'correct' || phase.value === 'corrected') return 'correct';
  return phase.value === 'wrong' ? 'wrong' : 'idle';
});
/** Hints while answering: IPA and example per preference, the meaning (always in recall). */
const hints = computed(() => {
  const { word, display } = props;
  const shown = !revealed.value;
  const meaningShown = shown && (props.step === 'recall' || display.showMeaning);
  const ipa = props.accent === 'en-US' ? word.phoneticUs : word.phoneticUk;
  return {
    ipa: shown && display.showPhonetic ? (ipa ?? '') : '',
    meaning: meaningShown ? word.senses.slice(0, MEANING_LINES) : [],
    example: shown && display.showExample ? word.example : undefined,
  };
});
const guidance = computed(() => {
  if (phase.value === 'correcting') return correctionGuidance();
  return answering.value && props.continuousSeconds > 0
    ? t('practice.session.answer.continuous', { seconds: props.continuousSeconds })
    : '';
});
const wrongAnswer = computed(() => (phase.value === 'correct' ? '' : props.current.answer));
const submitLabel = computed(() =>
  t(typing.value ? 'practice.common.actions.submit' : 'practice.common.actions.next'),
);

function correctionGuidance(): string {
  if (props.current.correctionTries > 0) return t('practice.session.answer.retry');
  return t(
    props.answerHidden
      ? 'practice.session.answer.fromMemory'
      : 'practice.session.answer.correction',
  );
}
</script>

<template>
  <div class="word-typed-step">
    <p v-if="studyMode" class="word-typed-step__target" lang="en">{{ word.headword }}</p>
    <WordAnswerInput
      :value="input"
      :placeholder="prompt"
      :readonly="!typing"
      :tone="tone"
      :focus-key="focusKey"
      @input="emit('input', $event)"
      @compose="emit('compose', $event)"
    />
    <p v-if="composing" class="word-typed-step__ime" role="status">
      {{ t('practice.session.imeHint') }}
    </p>
    <p v-if="hints.ipa" class="word-typed-step__hint" lang="en">{{ hints.ipa }}</p>
    <WordSenseList v-if="hints.meaning.length > 0" :senses="hints.meaning" />
    <WordExampleLine
      v-if="hints.example"
      :example="hints.example"
      blanked
      @play="emit('playExample')"
    />
    <div class="word-typed-step__controls">
      <WordStepTools :can-reveal="answering" @replay="emit('replay')" @reveal="emit('reveal')" />
      <Button
        :label="submitLabel"
        icon="pi pi-arrow-right"
        icon-pos="right"
        @click="emit('submit')"
      />
    </div>
    <p v-if="guidance" class="word-typed-step__guidance" role="status">{{ guidance }}</p>
    <WordRevealPanel
      v-if="revealed"
      :word="word"
      :accent="accent"
      :show-syllables="display.showSyllables"
      :show-example="display.showExample"
      :wrong-answer="wrongAnswer"
      @play="emit('play', $event)"
      @play-example="emit('playExample')"
    />
  </div>
</template>

<style scoped>
.word-typed-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  text-align: center;
}

.word-typed-step__target {
  margin: 0;
  color: var(--ui-accent);
  font-size: calc(2.25rem * var(--word-scale, 1));
  font-weight: 650;
  letter-spacing: 0.03em;
}

.word-typed-step__ime {
  margin: 0;
  padding: 0.35rem 0.75rem;
  border-radius: 0.5rem;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.85rem;
}

.word-typed-step__hint {
  max-width: 36rem;
  margin: 0;
  color: rgb(var(--ui-ink) / 80%);
  font-size: calc(1.05rem * var(--word-scale, 1));
  line-height: 1.5;
}

.word-typed-step__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
}

.word-typed-step__guidance {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.9rem;
}
</style>
