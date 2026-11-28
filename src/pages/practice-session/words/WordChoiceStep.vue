<script setup lang="ts">
/**
 * A choice step (SPEC 6.9): listen-choice (hear the word, the example blanked) or read-choice
 * (see the word, the example complete). Four option cards with hotkeys 1–4 and a smaller
 * "don't know" card (5); the eye button shows the word without answering, which counts as
 * "don't know". After the answer: the right and the chosen option are marked and the word is
 * revealed; a wrong answer waits for Enter or "Next".
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DictionaryAccent } from 'src/models/learning';
import type { PracticeWord, WordStepMode } from 'src/models/practice';
import type { PracticeDisplayPreferences } from 'src/models/practice-preferences';
import { correctOptionIndex } from 'src/services/practice/sessions/word-answer';
import type { CurrentStep } from 'src/services/practice/sessions/word-session-types';
import WordChoiceOption, { type WordOptionTone } from './WordChoiceOption.vue';
import WordExampleLine from './WordExampleLine.vue';
import WordRevealPanel from './WordRevealPanel.vue';
import WordStepTools from './WordStepTools.vue';

const props = defineProps<{
  word: PracticeWord;
  step: WordStepMode;
  current: CurrentStep;
  display: PracticeDisplayPreferences;
  accent: DictionaryAccent;
}>();
const emit = defineEmits<{
  choose: [index: number];
  dontKnow: [];
  replay: [];
  playExample: [];
  next: [];
  play: [accent: DictionaryAccent];
}>();

const { t } = useI18n();

const answering = computed(() => props.current.phase === 'answering');
const reading = computed(() => props.step === 'read_choice');
const prompt = computed(() =>
  t(
    reading.value ? 'practice.session.prompts.readChoice' : 'practice.session.prompts.listenChoice',
  ),
);
const promptIpa = computed(() => {
  const ipa = props.accent === 'en-US' ? props.word.phoneticUs : props.word.phoneticUk;
  return reading.value && props.display.showPhonetic ? (ipa ?? '') : '';
});
const example = computed(() =>
  answering.value && props.display.showExample ? props.word.example : undefined,
);
const options = computed(() => props.word.options ?? []);

function toneOf(index: number): WordOptionTone {
  if (answering.value) return 'idle';
  if (index === correctOptionIndex(props.word)) return 'correct';
  return index === props.current.chosenIndex ? 'wrong' : 'muted';
}
</script>

<template>
  <div class="word-choice-step">
    <p v-if="reading" class="word-choice-step__word" lang="en">{{ word.headword }}</p>
    <p v-if="promptIpa" class="word-choice-step__ipa" lang="en">{{ promptIpa }}</p>
    <WordStepTools
      :can-reveal="answering && !reading"
      @replay="emit('replay')"
      @reveal="emit('dontKnow')"
    />
    <p class="word-choice-step__prompt">{{ prompt }}</p>
    <WordExampleLine
      v-if="example"
      :example="example"
      :blanked="!reading"
      @play="emit('playExample')"
    />
    <div class="word-choice-step__options" role="group" :aria-label="prompt">
      <WordChoiceOption
        v-for="(option, index) in options"
        :key="option.wordKey"
        :option="option"
        :hotkey="index + 1"
        :tone="toneOf(index)"
        :disabled="!answering"
        @pick="emit('choose', index)"
      />
    </div>
    <button
      v-if="answering"
      type="button"
      class="word-choice-step__unknown"
      @click="emit('dontKnow')"
    >
      <kbd aria-hidden="true">5</kbd>
      {{ t('practice.session.actions.dontKnow') }}
    </button>
    <template v-else>
      <WordRevealPanel
        :word="word"
        :accent="accent"
        :show-syllables="display.showSyllables"
        :show-example="display.showExample"
        @play="emit('play', $event)"
        @play-example="emit('playExample')"
      />
      <Button
        :label="t('practice.common.actions.next')"
        icon="pi pi-arrow-right"
        icon-pos="right"
        @click="emit('next')"
      />
    </template>
  </div>
</template>

<style scoped>
.word-choice-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  text-align: center;
}

.word-choice-step__word {
  margin: 0;
  font-size: calc(2.4rem * var(--word-scale, 1));
  font-weight: 650;
  letter-spacing: 0.03em;
  overflow-wrap: anywhere;
}

.word-choice-step__ipa {
  margin: 0;
  color: var(--ui-muted);
}

.word-choice-step__prompt {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.95rem;
}

.word-choice-step__options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  width: min(100%, 40rem);
}

.word-choice-step__unknown {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.45rem 1rem;
  border: 1px dashed var(--ui-border);
  border-radius: 999px;
  background: transparent;
  color: var(--ui-muted);
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
}

.word-choice-step__unknown:hover {
  border-color: var(--ui-accent);
  color: rgb(var(--ui-ink));
}

.word-choice-step__unknown kbd {
  font-family: inherit;
  font-size: 0.75rem;
}

/* No key hints on a touch screen without a keyboard (as on the option cards). */
@media (hover: none) and (pointer: coarse) {
  .word-choice-step__unknown kbd {
    display: none;
  }
}

@media (max-width: 340px) {
  .word-choice-step__options {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
