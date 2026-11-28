<script setup lang="ts">
/**
 * One question of a vocabulary test: its position, the prompt (default slot: the word, or the
 * play button of a listening test), four meanings and "I don't know" on keys 1–5, and a way
 * back to the previous question to change its answer.
 */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { VocabTestQuestion } from 'src/models/practice-plan';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import VocabTestOptionButton from './VocabTestOptionButton.vue';

const props = defineProps<{
  question: VocabTestQuestion;
  /** 1-based position of the question in the test. */
  position: number;
  total: number;
  /** The answer given before, when the learner came back: an option, or null for "I don't know". */
  chosen?: number | null | undefined;
  canGoBack: boolean;
}>();
const emit = defineEmits<{ answer: [optionIndex: number | null]; previous: [] }>();

const { t } = useI18n();

const DONT_KNOW_KEY = 5;

function choose(index: number): void {
  if (index < props.question.options.length) emit('answer', index);
}

function goBack(): void {
  if (props.canGoBack) emit('previous');
}

usePracticeShortcuts('word', {
  'word.choice1': () => choose(0),
  'word.choice2': () => choose(1),
  'word.choice3': () => choose(2),
  'word.choice4': () => choose(3),
  'word.dontKnow': () => emit('answer', null),
  'word.previous': goBack,
});
</script>

<template>
  <div class="vocab-test-question">
    <p class="vocab-test-question__position">
      {{ t('practice.test.session.question', { n: position, total }) }}
    </p>
    <div class="vocab-test-question__prompt">
      <slot />
    </div>
    <div
      class="vocab-test-question__options"
      role="group"
      :aria-label="t('practice.common.labels.meaning')"
    >
      <VocabTestOptionButton
        v-for="(option, index) in question.options"
        :key="index"
        :hotkey="index + 1"
        :text="option"
        :chosen="chosen === index"
        lang="zh-CN"
        @choose="choose(index)"
      />
    </div>
    <VocabTestOptionButton
      class="vocab-test-question__unknown"
      :hotkey="DONT_KNOW_KEY"
      :text="t('practice.test.session.dontKnow')"
      :chosen="chosen === null"
      @choose="emit('answer', null)"
    />
    <div class="vocab-test-question__footer">
      <Button
        text
        size="small"
        severity="secondary"
        icon="pi pi-arrow-left"
        :label="t('practice.common.actions.previous')"
        :disabled="!canGoBack"
        @click="goBack"
      />
    </div>
  </div>
</template>

<style scoped>
.vocab-test-question {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  max-width: 40rem;
  margin: 0 auto;
  animation: vocab-test-question-enter 180ms ease-out;
}

@keyframes vocab-test-question-enter {
  from {
    opacity: 0;
    transform: translateY(0.35rem);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

.vocab-test-question__position {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.vocab-test-question__prompt {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  min-height: 8rem;
  justify-content: center;
  text-align: center;
}

.vocab-test-question__options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: 0.6rem;
}

.vocab-test-question__unknown {
  justify-content: center;
  min-height: 2.75rem;
  color: var(--ui-muted);
}

.vocab-test-question__footer {
  display: flex;
  justify-content: flex-start;
}

@media (prefers-reduced-motion: reduce) {
  .vocab-test-question {
    animation: none;
  }
}
</style>
