<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Popover from 'primevue/popover';
import ProgressSpinner from 'primevue/progressspinner';
import WordCardLearningActions from 'src/components/novel/WordCardLearningActions.vue';
import type { DictionaryAccent, DictionaryEntry, WordSelectionContext } from 'src/models/learning';
import { normalizePhonetic, stripPosPrefixes } from 'src/shared/dictionary-format';
import { toWordKey } from 'src/shared/practice-words';

const props = defineProps<{
  entry: DictionaryEntry | null;
  context?: WordSelectionContext | null;
  /** The looked-up word when there is no reader selection; names it when the dictionary has none. */
  word?: string;
  loading: boolean;
  error?: string;
}>();

const { t } = useI18n();
// The reader selection, else the looked-up word, else (lookups by entry) the headword itself.
const clickedWord = computed(
  () => props.context?.word ?? props.word ?? props.entry?.headword ?? '',
);
const showHeadword = computed(
  () => !!props.entry && toWordKey(clickedWord.value) !== toWordKey(props.entry.headword),
);

const emit = defineEmits<{
  playAudio: [word: string, accent: DictionaryAccent];
}>();
const popover = ref<InstanceType<typeof Popover> | null>(null);
const open = (event: Event) => popover.value?.show(event);

const pronunciations = computed(() => {
  const entry = props.entry;
  const word = clickedWord.value;
  return [
    {
      accent: 'en-GB' as const,
      label: t('practice.vocabulary.card.uk'),
      phonetic: normalizePhonetic(entry?.phoneticUk),
      action: t('practice.vocabulary.card.playUk', { word }),
    },
    {
      accent: 'en-US' as const,
      label: t('practice.vocabulary.card.us'),
      phonetic: normalizePhonetic(entry?.phoneticUs),
      action: t('practice.vocabulary.card.playUs', { word }),
    },
  ];
});
const definition = computed(() => {
  const entry = props.entry;
  const text = entry?.definitionZh || entry?.definitionEn;
  return entry && text
    ? stripPosPrefixes(text, entry.partsOfSpeech)
    : t('practice.common.wordCard.noDefinition');
});
const audioHint = computed(() => {
  const audio = props.entry?.audio ?? [];
  if (audio.length === 0) return t('practice.vocabulary.card.audioMissing');
  if (audio.some((item) => item.status === 'pending' || item.status === 'processing')) {
    return t('practice.vocabulary.card.audioPreparing');
  }
  if (audio.some((item) => item.status === 'failed')) {
    return t('practice.vocabulary.card.audioFailed');
  }
  return '';
});
defineExpose({ open });
</script>

<template>
  <Popover ref="popover" class="word-card-popover">
    <article class="word-card" aria-live="polite">
      <div v-if="loading" class="word-card__state">
        <ProgressSpinner style="width: 2rem; height: 2rem" stroke-width="5" />
        <span>{{ t('practice.vocabulary.card.loading') }}</span>
      </div>
      <div v-else-if="error" class="word-card__state word-card__error">{{ error }}</div>
      <template v-else-if="entry">
        <header class="word-card__header">
          <div lang="en">
            <strong>{{ clickedWord }}</strong>
            <span v-if="showHeadword">→ {{ entry.headword }}</span>
          </div>
          <span v-if="entry.isIelts" class="word-card__ielts">{{
            t('practice.vocabulary.card.ielts')
          }}</span>
        </header>
        <div class="word-card__pronunciations">
          <button
            v-for="item in pronunciations"
            :key="item.accent"
            type="button"
            :title="item.action"
            :aria-label="item.action"
            @click="emit('playAudio', clickedWord, item.accent)"
          >
            <i class="pi pi-volume-up" aria-hidden="true" /> {{ item.label }} {{ item.phonetic }}
          </button>
        </div>
        <div v-if="entry.partsOfSpeech.length" class="word-card__parts">
          <span v-for="part in entry.partsOfSpeech" :key="part">{{ part }}</span>
        </div>
        <p class="word-card__definition">
          {{ definition }}
        </p>
        <div v-if="context?.sourceText" class="word-card__context">
          <small>{{ t('practice.vocabulary.card.sourceText') }}</small>
          <p>{{ context.sourceText }}</p>
        </div>
        <div v-if="audioHint" class="word-card__hint">{{ audioHint }}</div>
        <WordCardLearningActions :entry="entry" />
      </template>
      <div v-else class="word-card__state">
        <strong lang="en">{{ clickedWord }}</strong>
        <span>{{ t('practice.vocabulary.card.notFound') }}</span>
      </div>
    </article>
  </Popover>
</template>

<style scoped>
:global(.word-card-popover.p-popover) {
  border: 1px solid var(--primary-opacity-20);
  background: var(--night-100, #242730);
  color: var(--moon-opacity-95, #f4f1e8);
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.42);
}
:global(.word-card-popover .p-popover-content) {
  padding: 1rem;
  background: transparent;
  color: inherit;
}
:global(.word-card-popover.p-popover::before) {
  border-bottom-color: var(--primary-opacity-20);
}
:global(.word-card-popover.p-popover::after) {
  border-bottom-color: var(--night-100, #242730);
}
.word-card {
  width: min(23rem, calc(100vw - 2rem));
  color: var(--moon-opacity-95);
}
.word-card__header,
.word-card__pronunciations,
.word-card__parts {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.word-card__header {
  justify-content: space-between;
  font-size: 1.1rem;
}
.word-card__header div {
  display: flex;
  gap: 0.5rem;
  align-items: baseline;
}
.word-card__header span {
  color: var(--moon-opacity-60);
  font-size: 0.8rem;
}
.word-card__ielts {
  padding: 0.15rem 0.4rem;
  border-radius: 999px;
  background: var(--primary-opacity-20);
  color: var(--primary-opacity-100) !important;
}
.word-card__pronunciations {
  margin-top: 0.75rem;
}
.word-card__pronunciations button {
  border: 1px solid var(--primary-opacity-20);
  border-radius: 6px;
  padding: 0.35rem 0.55rem;
  background: var(--white-opacity-5);
  color: inherit;
  cursor: pointer;
}
.word-card__pronunciations button:focus-visible {
  outline: 2px solid var(--primary-opacity-100);
  outline-offset: 2px;
}
.word-card__parts span {
  margin-top: 0.75rem;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  background: var(--white-opacity-10);
  font-size: 0.75rem;
}
.word-card__definition {
  white-space: pre-wrap;
  line-height: 1.65;
}
.word-card__context {
  border-top: 1px solid var(--white-opacity-10);
  padding-top: 0.65rem;
}
.word-card__context small,
.word-card__hint {
  color: var(--moon-opacity-60);
}
.word-card__context p {
  margin: 0.25rem 0 0;
}
.word-card__state {
  display: flex;
  min-height: 6rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
}
.word-card__error {
  color: #fca5a5;
}
</style>
