<script setup lang="ts">
/**
 * English text whose words can be looked up: every word is a button that opens the reader's
 * word card with the dictionary entry (save, mark known) and, when the `autoPlayOnLookup`
 * preference is on, reads the word aloud. `lookup` lets a session stop its own audio first.
 */
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import WordCardPopover from 'src/components/novel/WordCardPopover.vue';
import { useSpeechPlayer } from 'src/composables/practice/sessions/useSpeechPlayer';
import type { DictionaryAccent, DictionaryEntry, WordSelectionContext } from 'src/models/learning';
import { LearningApi } from 'src/services/learning-api';
import { practiceSpeechUrl } from 'src/services/practice-api';
import { practiceErrorKey } from 'src/services/practice-error';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';

const props = defineProps<{ text: string }>();

const emit = defineEmits<{ lookup: [word: string] }>();

interface Segment {
  text: string;
  start: number;
  word: boolean;
}

/** What the word card exposes (its `.vue` type is not visible to every type-aware tool). */
interface WordCardExposed {
  open: (event: Event) => void;
}

const WORD = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;

/** The text cut into words (letters with inner apostrophes or hyphens) and what lies between. */
function segmentsOf(text: string): Segment[] {
  const segments: Segment[] = [];
  let end = 0;
  for (const match of text.matchAll(WORD)) {
    const gap = text.slice(end, match.index);
    if (gap !== '') segments.push({ text: gap, start: end, word: false });
    segments.push({ text: match[0], start: match.index, word: true });
    end = match.index + match[0].length;
  }
  const rest = text.slice(end);
  if (rest !== '') segments.push({ text: rest, start: end, word: false });
  return segments;
}

const { t } = useI18n();
const store = usePracticePreferencesStore();
const reader = useReaderStore();
const player = useSpeechPlayer();
const card = ref<WordCardExposed | null>(null);
const entry = shallowRef<DictionaryEntry | null>(null);
const context = shallowRef<WordSelectionContext | null>(null);
const loading = ref(false);
const error = ref('');
let latestLookup = 0;

const segments = computed(() => segmentsOf(props.text));

function playWord(word: string, accent: DictionaryAccent): void {
  void player.play(practiceSpeechUrl(word, accent));
}

async function loadEntry(word: string, lookupId: number): Promise<void> {
  try {
    const found = await LearningApi.lookupDictionary(word);
    if (lookupId === latestLookup) entry.value = found;
  } catch (cause) {
    if (lookupId === latestLookup) error.value = t(practiceErrorKey(cause));
  } finally {
    if (lookupId === latestLookup) loading.value = false;
  }
}

function lookUp(segment: Segment, event: MouseEvent): void {
  const word = segment.text.replace(/’/g, "'");
  emit('lookup', word);
  // Still inside the click: the browser lets this play count as user-started audio.
  if (store.preferences.sound.autoPlayOnLookup) playWord(word, reader.wordPronunciation);
  context.value = {
    paragraphId: '',
    word,
    targetStart: segment.start,
    targetEnd: segment.start + segment.text.length,
    sentenceText: props.text,
  };
  entry.value = null;
  error.value = '';
  loading.value = true;
  card.value?.open(event);
  latestLookup += 1;
  void loadEntry(word, latestLookup);
}
</script>

<template>
  <span class="practice-lookup-text" lang="en">
    <template v-for="segment in segments" :key="segment.start">
      <button
        v-if="segment.word"
        type="button"
        class="practice-lookup-text__word"
        @click.stop="lookUp(segment, $event)"
      >
        {{ segment.text }}
      </button>
      <template v-else>{{ segment.text }}</template>
    </template>
    <WordCardPopover
      ref="card"
      :entry="entry"
      :context="context"
      :loading="loading"
      :error="error"
      @play-audio="playWord"
    />
  </span>
</template>

<style scoped>
.practice-lookup-text__word {
  display: inline;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: none;
  color: inherit;
  font: inherit;
  line-height: inherit;
  letter-spacing: inherit;
  text-align: inherit;
  cursor: pointer;
}

.practice-lookup-text__word:hover {
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.practice-lookup-text__word:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 1px;
}
</style>
