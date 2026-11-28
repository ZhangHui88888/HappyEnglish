<script setup lang="ts">
/**
 * What the learner sees after answering (SPEC 6.9): the word (split into syllables when that
 * display preference is on), its IPA per accent, the meaning, the complete example sentence,
 * and the typed answer when it was wrong.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DictionaryAccent } from 'src/models/learning';
import type { PracticeWord } from 'src/models/practice';
import WordExampleLine from './WordExampleLine.vue';
import WordPhonetics from './WordPhonetics.vue';
import WordSenseList from './WordSenseList.vue';

const props = withDefaults(
  defineProps<{
    word: PracticeWord;
    accent: DictionaryAccent;
    showSyllables: boolean;
    showExample: boolean;
    /** A wrong typed answer, shown struck through above the word. */
    wrongAnswer?: string | undefined;
  }>(),
  { wrongAnswer: '' },
);
const emit = defineEmits<{ play: [accent: DictionaryAccent]; playExample: [] }>();

const { t } = useI18n();

const spelling = computed(() => (props.showSyllables ? props.word.syllables : props.word.headword));
const example = computed(() => (props.showExample ? props.word.example : undefined));
</script>

<template>
  <section class="word-reveal-panel">
    <p v-if="wrongAnswer" class="word-reveal-panel__typed">
      <span>{{ t('practice.common.labels.yourAnswer') }}</span>
      <s lang="en">{{ wrongAnswer }}</s>
    </p>
    <p class="word-reveal-panel__word" lang="en">{{ spelling }}</p>
    <WordPhonetics :word="word" :accent="accent" @play="emit('play', $event)" />
    <WordSenseList v-if="word.senses.length > 0" :senses="word.senses" />
    <p v-else class="word-reveal-panel__empty">{{ t('practice.common.wordCard.noDefinition') }}</p>
    <WordExampleLine
      v-if="example"
      :example="example"
      :blanked="false"
      @play="emit('playExample')"
    />
  </section>
</template>

<style scoped>
.word-reveal-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  padding: 1rem 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.875rem;
  background: var(--ui-card);
  text-align: center;
}

.word-reveal-panel__typed {
  display: flex;
  gap: 0.5rem;
  margin: 0;
  color: var(--color-danger);
  font-size: 0.9rem;
}

.word-reveal-panel__word {
  margin: 0;
  font-size: calc(1.9rem * var(--word-scale, 1));
  font-weight: 650;
  letter-spacing: 0.03em;
  overflow-wrap: anywhere;
}

.word-reveal-panel__empty {
  margin: 0;
  color: var(--ui-muted);
}
</style>
