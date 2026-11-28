<script setup lang="ts">
import { computed, ref } from 'vue';
import { useVocabularyStore } from 'src/stores/vocabulary';
import Popover from 'primevue/popover';
import ProgressSpinner from 'primevue/progressspinner';
import type { DictionaryAccent, DictionaryEntry, WordSelectionContext } from 'src/models/learning';

const props = defineProps<{
  entry: DictionaryEntry | null;
  context: WordSelectionContext | null;
  loading: boolean;
  error?: string;
}>();

const vocabulary = useVocabularyStore();
const mastered = computed(() => (props.entry ? vocabulary.isMastered(props.entry.id) : false));
const toggleMastered = () => {
  if (props.entry) vocabulary.setMastered(props.entry.id, !mastered.value);
};

const emit = defineEmits<{
  playAudio: [word: string, accent: DictionaryAccent];
}>();
const popover = ref<InstanceType<typeof Popover> | null>(null);
const open = (event: Event) => popover.value?.show(event);
const formatPhonetic = (value?: string) => {
  if (!value) return '';
  const normalized = value.replace(/'/g, 'ˈ').replace(/:/g, 'ː').replace(/ә/g, 'ə');
  return normalized.includes('/') || normalized.includes('[') || normalized.includes(']')
    ? normalized
    : `/${normalized}/`;
};
const canPlayAudio = (_entry: DictionaryEntry, _accent: DictionaryAccent) => true;
const audioStatusLabel = (entry: DictionaryEntry, accent: DictionaryAccent) => {
  void entry;
  void accent;
  return '播放当前词形发音';
};
const formatDefinition = (entry: DictionaryEntry) => {
  const definition = entry.definitionZh || entry.definitionEn;
  if (!definition) return '暂无释义';
  const parts = new Set(entry.partsOfSpeech.map((part) => part.toLowerCase()));
  return definition
    .split(/\r?\n/)
    .map((line) =>
      line.replace(/^\s*([a-z]{1,6})\.\s+/i, (prefix, part: string) =>
        parts.has(part.toLowerCase()) ? '' : prefix,
      ),
    )
    .join('\n');
};
const audioHint = (entry: DictionaryEntry) => {
  if (entry.audio.length === 0) return '发音尚未生成';
  if (entry.audio.some((audio) => audio.status === 'pending' || audio.status === 'processing')) {
    return '部分发音准备中';
  }
  if (entry.audio.some((audio) => audio.status === 'failed')) return '部分发音生成失败';
  return '';
};
defineExpose({ open });
</script>

<template>
  <Popover ref="popover" class="word-card-popover">
    <article class="word-card" aria-live="polite">
      <div v-if="loading" class="word-card__state">
        <ProgressSpinner style="width: 2rem; height: 2rem" stroke-width="5" />
        <span>正在读取本地词典…</span>
      </div>
      <div v-else-if="error" class="word-card__state word-card__error">{{ error }}</div>
      <template v-else-if="entry">
        <header class="word-card__header">
          <div>
            <strong>{{ context?.word }}</strong>
            <span v-if="entry.headword !== context?.word.toLowerCase()"
              >→ {{ entry.headword }}</span
            >
          </div>
          <span v-if="entry.isIelts" class="word-card__ielts">IELTS</span>
        </header>
        <div class="word-card__pronunciations">
          <button
            type="button"
            :disabled="!canPlayAudio(entry, 'en-GB')"
            :title="audioStatusLabel(entry, 'en-GB')"
            :aria-label="`${audioStatusLabel(entry, 'en-GB')}：英式 ${context?.word ?? ''}`"
            @click="emit('playAudio', context?.word ?? entry.headword, 'en-GB')"
          >
            <i class="pi pi-volume-up" /> 英 {{ formatPhonetic(entry.phoneticUk) }}
          </button>
          <button
            type="button"
            :disabled="!canPlayAudio(entry, 'en-US')"
            :title="audioStatusLabel(entry, 'en-US')"
            :aria-label="`${audioStatusLabel(entry, 'en-US')}：美式 ${context?.word ?? ''}`"
            @click="emit('playAudio', context?.word ?? entry.headword, 'en-US')"
          >
            <i class="pi pi-volume-up" /> 美 {{ formatPhonetic(entry.phoneticUs) }}
          </button>
        </div>
        <div v-if="entry.partsOfSpeech.length" class="word-card__parts">
          <span v-for="part in entry.partsOfSpeech" :key="part">{{ part }}</span>
        </div>
        <p class="word-card__definition">
          {{ formatDefinition(entry) }}
        </p>
        <div v-if="context?.sourceText" class="word-card__context">
          <small>当前对应</small>
          <p>{{ context.sourceText }}</p>
        </div>
        <div v-if="audioHint(entry)" class="word-card__hint">{{ audioHint(entry) }}</div>
        <footer class="word-card__learning">
          <button
            type="button"
            class="word-card__mastery"
            :class="{ 'is-mastered': mastered }"
            :aria-pressed="mastered"
            :aria-label="mastered ? '已掌握，移回待学习' : '标记已掌握'"
            @click="toggleMastered"
          >
            <i :class="mastered ? 'pi pi-check-circle' : 'pi pi-check'" aria-hidden="true" />
            {{ mastered ? '已掌握 · 撤销' : '标记已掌握' }}
          </button>
          <small>{{
            mastered ? '所有词库已同步，不再高亮此词' : '同步所有词库中的同一单词'
          }}</small>
        </footer>
        <p v-if="vocabulary.storageError" role="alert">{{ vocabulary.storageError }}</p>
      </template>
      <div v-else class="word-card__state">
        <strong>{{ context?.word }}</strong>
        <span>本地词典未收录该词，不生成推测释义。</span>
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
.word-card__pronunciations button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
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
.word-card__learning {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem;
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--primary-opacity-15);
}
.word-card__learning small {
  color: var(--moon-opacity-60);
  font-size: 0.75rem;
}
.word-card__mastery {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.8rem;
  border: 1px solid var(--primary-opacity-30);
  border-radius: 8px;
  color: var(--primary-opacity-100);
  background: var(--primary-opacity-10);
  cursor: pointer;
  font: inherit;
  font-size: 0.85rem;
}
.word-card__mastery:hover,
.word-card__mastery.is-mastered {
  background: var(--primary-opacity-20);
}
.word-card__mastery:focus-visible {
  outline: 2px solid var(--primary-opacity-100);
  outline-offset: 3px;
}
</style>
