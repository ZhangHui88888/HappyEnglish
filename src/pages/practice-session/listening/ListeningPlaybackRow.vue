<script setup lang="ts">
/**
 * One sentence of continuous playback: its number (click to play from here), the English words
 * (or a mask while English is hidden) and, after the last sentence of a paragraph, the source.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeLookupText from 'src/components/practice/PracticeLookupText.vue';
import type { SessionSentence } from './listening-types';

const props = defineProps<{
  sentence: SessionSentence;
  current: boolean;
  playing: boolean;
  showEnglish: boolean;
  /** Paragraph source shown below this sentence; `''` for none. */
  source: string;
}>();

const emit = defineEmits<{ jump: []; lookup: [] }>();

const { t } = useI18n();
const speaking = computed(() => props.current && props.playing);
/** Hidden English keeps the shape of the sentence (one mark per word) but not its words. */
const masked = computed(() => props.sentence.textEn.replace(/\S+/g, '•••'));
</script>

<template>
  <li
    class="listening-row"
    :class="{ 'is-current': current }"
    :aria-current="current"
    @click="emit('jump')"
  >
    <button
      type="button"
      class="listening-row__jump"
      :aria-label="t('practice.listeningSession.playback.jump', { n: sentence.ordinal })"
      @click.stop="emit('jump')"
    >
      <i v-if="speaking" class="pi pi-volume-up" aria-hidden="true" />
      <span v-else aria-hidden="true">{{ sentence.ordinal }}</span>
    </button>
    <div class="listening-row__body">
      <p v-if="showEnglish" class="listening-row__english">
        <PracticeLookupText :text="sentence.textEn" @lookup="emit('lookup')" />
      </p>
      <p v-else class="listening-row__english listening-row__english--hidden" aria-hidden="true">
        {{ masked }}
      </p>
      <p v-if="source" class="listening-row__source">{{ source }}</p>
    </div>
  </li>
</template>

<style scoped>
.listening-row {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.55rem 0.65rem;
  border: 1px solid transparent;
  border-radius: 12px;
  cursor: pointer;
}

.listening-row:hover {
  background: var(--white-opacity-4);
}

.listening-row.is-current {
  border-color: rgb(var(--ui-accent-rgb) / 15%);
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.listening-row__jump {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  height: 2rem;
  margin-top: 0.1rem;
  padding: 0 0.4rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-card);
  color: var(--ui-muted);
  font: inherit;
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.is-current .listening-row__jump {
  border-color: var(--ui-accent);
  color: var(--ui-accent);
}

.listening-row__body {
  flex: 1 1 auto;
  min-width: 0;
}

.listening-row__english {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.listening-row__english--hidden {
  color: var(--ui-muted);
  letter-spacing: 0.08em;
}

.listening-row__source {
  margin: 0.4rem 0 0;
  color: var(--ui-muted);
  font-size: 0.9rem;
  line-height: 1.6;
}
</style>
