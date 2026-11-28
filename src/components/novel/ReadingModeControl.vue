<script setup lang="ts">
import { computed, ref } from 'vue';
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';
import { useReaderStore, type ReadingMode, type WordPronunciationMode } from 'src/stores/reader';
const reader = useReaderStore();
const emit = defineEmits<{ select: [] }>();
const options: { value: ReadingMode; label: string }[] = [
  { value: 'chinese', label: '纯中文' },
  { value: 'english', label: '纯英文' },
  { value: 'bilingual', label: '中英双语' },
];
const select = (mode: ReadingMode) => {
  reader.mode = mode;
  emit('select');
};
const pronunciationMenu = ref<InstanceType<typeof Menu> | null>(null);
const pronunciationOptions: Array<{
  value: WordPronunciationMode;
  label: string;
  shortLabel: string;
}> = [
  { value: 'en-GB', label: '点击播放英式发音', shortLabel: '英式' },
  { value: 'en-US', label: '点击播放美式发音', shortLabel: '美式' },
];
const currentPronunciation = computed(
  () =>
    pronunciationOptions.find((option) => option.value === reader.wordPronunciation) ??
    pronunciationOptions[0]!,
);
const pronunciationMenuItems = computed<MenuItem[]>(() =>
  pronunciationOptions.map((option) => ({
    label: option.label,
    icon: reader.wordPronunciation === option.value ? 'pi pi-check' : 'pi pi-volume-up',
    command: () => {
      reader.wordPronunciation = option.value;
    },
  })),
);
const togglePronunciationMenu = (event: Event) => pronunciationMenu.value?.toggle(event);
</script>

<template>
  <div class="reading-controls">
    <div class="reading-modes" role="group" aria-label="阅读语言">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        :aria-pressed="reader.mode === option.value"
        @click="select(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
    <button
      v-if="reader.mode === 'bilingual'"
      type="button"
      class="reading-order"
      :title="reader.englishFirst ? '切换为中文在上、英文在下' : '切换为英文在上、中文在下'"
      aria-label="互换双语上下位置"
      @click="
        reader.englishFirst = !reader.englishFirst;
        emit('select');
      "
    >
      <i class="pi pi-sort-alt" aria-hidden="true" />
      {{ reader.englishFirst ? '英文在上' : '中文在上' }}
    </button>
    <button
      type="button"
      class="reading-vocabulary"
      :aria-pressed="reader.highlightVocabulary"
      aria-label="学习词汇高亮"
      :title="reader.highlightVocabulary ? '关闭学习词汇高亮' : '显示学习词汇高亮'"
      @click="reader.highlightVocabulary = !reader.highlightVocabulary"
    >
      <i class="pi pi-pencil" aria-hidden="true" />
      词汇高亮
    </button>
    <button
      type="button"
      class="reading-pronunciation reading-pronunciation--active"
      :title="currentPronunciation.label"
      :aria-label="`单词点击发音：${currentPronunciation.shortLabel}`"
      aria-haspopup="menu"
      @click="togglePronunciationMenu"
    >
      <i class="pi pi-volume-up" aria-hidden="true" />
      单词发音 · {{ currentPronunciation.shortLabel }}
      <i class="pi pi-chevron-down reading-pronunciation__chevron" aria-hidden="true" />
    </button>
    <Menu ref="pronunciationMenu" :model="pronunciationMenuItems" popup />
  </div>
</template>

<style scoped>
.reading-controls,
.reading-modes {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}
.reading-controls {
  flex-wrap: wrap;
  gap: 0.5rem;
}
.reading-modes {
  padding: 0.2rem;
  background: var(--white-opacity-10);
  border: 1px solid var(--white-opacity-20);
  border-radius: 0.5rem;
}
button {
  border: 0;
  background: transparent;
  color: var(--moon-opacity-80);
  cursor: pointer;
  font: inherit;
  font-size: 0.8125rem;
  white-space: nowrap;
  padding: 0.45rem 0.65rem;
  border-radius: 0.35rem;
}
button[aria-pressed='true'] {
  color: var(--primary-opacity-100);
  background: var(--primary-opacity-15);
  font-weight: 700;
}
button:hover {
  background: var(--primary-opacity-10);
}
button:focus-visible {
  outline: 2px solid var(--primary-opacity-70);
  outline-offset: 2px;
}
.reading-order,
.reading-vocabulary,
.reading-pronunciation {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}
.reading-vocabulary {
  border: 1px solid var(--white-opacity-20);
}
.reading-pronunciation {
  border: 1px solid var(--white-opacity-20);
}
.reading-pronunciation--active {
  color: var(--primary-opacity-100);
  background: var(--primary-opacity-10);
  border-color: var(--primary-opacity-40);
}
.reading-pronunciation__chevron {
  font-size: 0.65rem;
}
.reading-vocabulary[aria-pressed='true'] {
  color: var(--color-danger, #f87171);
  background: rgba(239, 68, 68, 0.12);
  border-color: currentColor;
}
@media (max-width: 600px) {
  button {
    padding: 0.4rem 0.45rem;
  }
}
</style>
