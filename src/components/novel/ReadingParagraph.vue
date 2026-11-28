<script setup lang="ts">
import { computed, ref } from 'vue';
import TranslationLearningText from './TranslationLearningText.vue';
import type { Paragraph } from 'src/models/novel';
import type { SentenceCue, WordSelectionContext } from 'src/models/learning';
import { useReaderStore } from 'src/stores/reader';
import {
  splitReadingParts,
  splitReadingSentences,
  type SentenceSegment,
} from 'src/utils/reading-sentences';

const props = defineProps<{
  paragraph: Paragraph;
  translationText: string;
  ieltsForms: Set<string>;
  activeCue?: SentenceCue | null | undefined;
  cues?: SentenceCue[] | undefined;
  selectedRange?: { start: number; end: number } | undefined;
}>();
const emit = defineEmits<{
  wordClick: [event: MouseEvent, context: WordSelectionContext];
  playSentence: [cue: SentenceCue];
}>();

interface SentencePair {
  source: SentenceSegment | null;
  translation: SentenceSegment | null;
  cue: SentenceCue | null;
}

type SentenceSide = 'source' | 'translation';

const reader = useReaderStore();
const hoveredSentenceIndex = ref<number | null>(null);
const languages = computed(() => (reader.englishFirst ? ['en', 'zh'] : ['zh', 'en']));

const sourceSentences = computed(() => splitReadingSentences(props.paragraph.text, 'zh'));
const translationSentences = computed(() => splitReadingSentences(props.translationText, 'en'));
const sourceParts = computed(() => splitReadingParts(props.paragraph.text, sourceSentences.value));
const translationParts = computed(() =>
  splitReadingParts(props.translationText, translationSentences.value),
);
const hoveredSentenceSide = ref<SentenceSide | null>(null);

const combineSegments = (
  text: string,
  segments: SentenceSegment[],
  indexes: number[],
): SentenceSegment | null => {
  const first = segments[indexes[0] ?? -1];
  const last = segments[indexes[indexes.length - 1] ?? -1];
  if (!first || !last) return null;
  return {
    text: text.slice(first.start, last.end),
    start: first.start,
    end: last.end,
  };
};

const findCue = (translation: SentenceSegment | null): SentenceCue | null =>
  translation
    ? ((props.cues ?? []).find(
        (item) => item.targetStart < translation.end && item.targetEnd > translation.start,
      ) ?? null)
    : null;

/**
 * AI 翻译不一定与原文保持相同的句数：可能把两句合译，也可能把一句拆成多句。
 * 用单调的比例桶建立双向映射，保证两种纯语言模式中的每个句子都能找到非空对照。
 */
const alignedSentencePairs = computed<{ source: SentencePair[]; translation: SentencePair[] }>(
  () => {
    const sources = sourceSentences.value;
    const translations = translationSentences.value;
    const sourceCount = sources.length;
    const translationCount = translations.length;
    if (!sourceCount || !translationCount) return { source: [], translation: [] };

    const sourceToTranslation = sources.map((_, index) =>
      Math.min(translationCount - 1, Math.floor((index * translationCount) / sourceCount)),
    );
    const translationToSource = translations.map((_, index) =>
      Math.min(sourceCount - 1, Math.floor((index * sourceCount) / translationCount)),
    );

    const sourcePairs = sources.map((source, sourceIndex) => {
      const translationIndexes =
        sourceCount <= translationCount
          ? translationToSource.reduce<number[]>((indexes, mappedSourceIndex, translationIndex) => {
              if (mappedSourceIndex === sourceIndex) indexes.push(translationIndex);
              return indexes;
            }, [])
          : [sourceToTranslation[sourceIndex]!];
      const translation = combineSegments(props.translationText, translations, translationIndexes);
      return { source, translation, cue: findCue(translation) };
    });

    const translationPairs = translations.map((translation, translationIndex) => {
      const sourceIndexes =
        sourceCount >= translationCount
          ? sourceToTranslation.reduce<number[]>((indexes, mappedTranslationIndex, sourceIndex) => {
              if (mappedTranslationIndex === translationIndex) indexes.push(sourceIndex);
              return indexes;
            }, [])
          : [translationToSource[translationIndex]!];
      return {
        source: combineSegments(props.paragraph.text, sources, sourceIndexes),
        translation,
        cue: findCue(translation),
      };
    });

    return { source: sourcePairs, translation: translationPairs };
  },
);

const activeTranslationIndex = computed(() => {
  const cue = props.activeCue;
  if (!cue || cue.paragraphId !== props.paragraph.id) return -1;
  return translationSentences.value.findIndex(
    (sentence) => cue.targetStart < sentence.end && cue.targetEnd > sentence.start,
  );
});

const activeSentencePair = computed(() => {
  const index = activeTranslationIndex.value;
  return index >= 0 ? (alignedSentencePairs.value.translation[index] ?? null) : null;
});

const activeTranslationText = computed(() =>
  reader.mode === 'english'
    ? (activeSentencePair.value?.source?.text ?? '')
    : (activeSentencePair.value?.translation?.text ?? ''),
);
const activeTranslationOffset = computed(() =>
  reader.mode === 'chinese' ? (activeSentencePair.value?.translation?.start ?? 0) : 0,
);
const hasActiveTranslation = computed(
  () => reader.mode !== 'bilingual' && Boolean(activeTranslationText.value),
);

const isActiveSentence = (side: SentenceSide, index: number) => {
  const pair = activeSentencePair.value;
  if (!pair) return false;
  if (side === 'translation') return index === activeTranslationIndex.value;
  const source = sourceSentences.value[index];
  return Boolean(
    source && pair.source && source.start < pair.source.end && source.end > pair.source.start,
  );
};

const hoveredPair = computed(() => {
  const index = hoveredSentenceIndex.value;
  if (index === null) return null;
  const pairs =
    hoveredSentenceSide.value === 'translation'
      ? alignedSentencePairs.value.translation
      : alignedSentencePairs.value.source;
  return pairs[index] ?? null;
});
const hoveredTranslationText = computed(() => {
  if (!hoveredPair.value) return '';
  return reader.mode === 'english'
    ? (hoveredPair.value.source?.text ?? '')
    : (hoveredPair.value.translation?.text ?? '');
});
const hasHoverTranslation = computed(
  () => reader.mode !== 'bilingual' && Boolean(hoveredTranslationText.value),
);
const displayedTranslationText = computed(() =>
  hasActiveTranslation.value ? activeTranslationText.value : hoveredTranslationText.value,
);
const displayedTranslationOffset = computed(() =>
  hasActiveTranslation.value
    ? activeTranslationOffset.value
    : (hoveredPair.value?.translation?.start ?? 0),
);
const displayedCue = computed(() =>
  hasActiveTranslation.value ? (props.activeCue ?? null) : (hoveredPair.value?.cue ?? null),
);
const hasDisplayedTranslation = computed(
  () => hasActiveTranslation.value || hasHoverTranslation.value,
);

const setHoveredSentence = (index: number, side: SentenceSide) => {
  hoveredSentenceIndex.value = index;
  hoveredSentenceSide.value = side;
};
const clearHoveredSentence = () => {
  hoveredSentenceIndex.value = null;
  hoveredSentenceSide.value = null;
};
const playHoveredSentence = (event: MouseEvent) => {
  event.stopPropagation();
  if (displayedCue.value) emit('playSentence', displayedCue.value);
};
</script>

<template>
  <div
    class="reading-paragraph"
    :data-paragraph-id="paragraph.id"
    @mouseleave="clearHoveredSentence"
  >
    <template v-if="reader.mode === 'bilingual'">
      <p
        v-for="lang in languages"
        :key="lang"
        :lang="lang"
        class="reading-text"
        :class="`reading-text--${lang}`"
      >
        <template v-if="lang === 'zh'">
          <template v-for="(part, index) in sourceParts" :key="`zh-${part.start}-${index}`">
            <span
              v-if="part.sentenceIndex !== null"
              class="reading-sentence"
              :class="{
                'reading-sentence--hovered': hoveredSentenceIndex === part.sentenceIndex,
                'reading-sentence--spoken': isActiveSentence('source', part.sentenceIndex),
              }"
              @mouseenter="setHoveredSentence(part.sentenceIndex, 'source')"
              >{{ part.text
              }}<button
                v-if="hoveredSentenceIndex === part.sentenceIndex"
                type="button"
                class="reading-inline-audio"
                :disabled="!hoveredPair?.cue"
                :title="hoveredPair?.cue ? '播放这一句' : '暂无语音'"
                :aria-label="
                  hoveredPair?.cue ? `播放句子：${hoveredPair.translation?.text ?? ''}` : '暂无语音'
                "
                @click="playHoveredSentence"
              >
                <i class="pi pi-volume-up" aria-hidden="true" /></button
            ></span>
            <span v-else>{{ part.text }}</span>
          </template>
        </template>
        <template v-else-if="translationText">
          <template v-for="(part, index) in translationParts" :key="`en-${part.start}-${index}`">
            <span
              v-if="part.sentenceIndex !== null"
              class="reading-sentence"
              :class="{
                'reading-sentence--hovered': hoveredSentenceIndex === part.sentenceIndex,
                'reading-sentence--spoken': isActiveSentence('translation', part.sentenceIndex),
              }"
              @mouseenter="setHoveredSentence(part.sentenceIndex, 'translation')"
            >
              <TranslationLearningText
                :paragraph-id="paragraph.id"
                :text="part.text"
                :text-offset="part.start"
                :ielts-forms="ieltsForms"
                :active-cue="activeCue"
                :cues="cues"
                :selected-range="selectedRange"
                @word-click="(event, context) => emit('wordClick', event, context)"
                @play-sentence="(cue) => emit('playSentence', cue)"
              />
            </span>
            <span v-else>{{ part.text }}</span>
          </template>
        </template>
        <span v-else class="reading-untranslated">本段尚未翻译</span>
      </p>
    </template>
    <template v-else-if="reader.mode === 'chinese'">
      <p class="reading-text reading-text--zh" lang="zh">
        <template v-for="(part, index) in sourceParts" :key="`zh-${part.start}-${index}`">
          <span
            v-if="part.sentenceIndex !== null"
            class="reading-sentence"
            :class="{
              'reading-sentence--hovered': hoveredSentenceIndex === part.sentenceIndex,
              'reading-sentence--spoken': isActiveSentence('source', part.sentenceIndex),
            }"
            @mouseenter="setHoveredSentence(part.sentenceIndex, 'source')"
            >{{ part.text }}</span
          >
          <span v-else>{{ part.text }}</span>
        </template>
      </p>
    </template>
    <template v-else>
      <p v-if="translationText" class="reading-text reading-text--en" lang="en">
        <template v-for="(part, index) in translationParts" :key="`en-${part.start}-${index}`">
          <span
            v-if="part.sentenceIndex !== null"
            class="reading-sentence"
            :class="{
              'reading-sentence--hovered': hoveredSentenceIndex === part.sentenceIndex,
              'reading-sentence--spoken': isActiveSentence('translation', part.sentenceIndex),
            }"
            @mouseenter="setHoveredSentence(part.sentenceIndex, 'translation')"
          >
            <TranslationLearningText
              :paragraph-id="paragraph.id"
              :text="part.text"
              :text-offset="part.start"
              :ielts-forms="ieltsForms"
              :active-cue="activeCue"
              :cues="cues"
              :selected-range="selectedRange"
              @word-click="(event, context) => emit('wordClick', event, context)"
              @play-sentence="(cue) => emit('playSentence', cue)"
            />
          </span>
          <span v-else>{{ part.text }}</span>
        </template>
      </p>
      <p v-else class="reading-untranslated" lang="en">本段尚未翻译，请先翻译本章</p>
    </template>

    <!-- 纯语言模式下，悬停句子的对应翻译以内联方式显示在本段下方。 -->
    <div
      v-if="hasDisplayedTranslation"
      class="reading-hover-translation"
      :class="{ 'reading-active-translation': hasActiveTranslation }"
      :lang="reader.mode === 'english' ? 'zh' : 'en'"
    >
      <span class="reading-hover-translation-label">
        {{ hasActiveTranslation ? '当前播放句翻译' : '对应句翻译' }}
      </span>
      <span v-if="reader.mode === 'english'" class="reading-hover-translation-source" lang="zh">
        {{ displayedTranslationText }}
      </span>
      <TranslationLearningText
        v-else
        :paragraph-id="paragraph.id"
        :text="displayedTranslationText"
        :text-offset="displayedTranslationOffset"
        :ielts-forms="ieltsForms"
        :selected-range="selectedRange"
        :cues="[]"
        @word-click="(event, context) => emit('wordClick', event, context)"
      />
      <button
        type="button"
        class="reading-hover-audio"
        :class="{ 'reading-hover-audio--ready': Boolean(displayedCue) }"
        :disabled="!displayedCue"
        :title="displayedCue ? (hasActiveTranslation ? '重播这一句' : '播放这一句') : '暂无语音'"
        :aria-label="displayedCue ? `播放句子：${displayedCue.text}` : '暂无语音'"
        @click="playHoveredSentence"
      >
        <i class="pi pi-volume-up" />
        <span>{{
          displayedCue ? (hasActiveTranslation ? '重播本句' : '播放本句') : '暂无语音'
        }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.reading-text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--reader-font-size, 1.125rem);
  line-height: 1.9;
  color: var(--moon-opacity-95);
}
.reading-text--zh {
  font-family: 'Noto Serif JP', 'Songti SC', 'STSong', 'SimSun', serif;
}
.reading-text--en {
  font-family: Georgia, 'Times New Roman', serif;
  color: var(--primary-opacity-100);
  font-size: calc(var(--reader-font-size, 1.125rem) * 1.1);
}
.reading-text + .reading-text {
  margin-top: 0.85em;
  padding-top: 0.75em;
  border-top: 1px solid var(--white-opacity-10);
}
.reading-sentence {
  border-radius: 0.18em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  transition: background-color 120ms ease;
}
.reading-sentence:hover,
.reading-sentence--hovered {
  background: var(--primary-opacity-10);
}
.reading-sentence--spoken {
  /* English speech is painted once by TranslationLearningText. */
  background: transparent;
}
.reading-text--zh .reading-sentence--spoken {
  background: rgba(96, 165, 250, 0.18);
  padding-block: 0.08em;
}
.reading-untranslated {
  font: 0.875rem/1.6 sans-serif;
  color: var(--moon-opacity-60);
}
.reading-hover-translation {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.4rem 0.65rem;
  margin-top: 0.45rem;
  padding: 0.35rem 0 0.15rem;
  border-top: 1px solid var(--white-opacity-10);
  color: var(--moon-opacity-80);
  font-family: Georgia, 'Times New Roman', serif;
  font-size: calc(var(--reader-font-size, 1.125rem) * 1.03);
  line-height: 1.7;
}
.reading-active-translation {
  border-top-color: var(--primary-opacity-30);
  background: rgba(96, 165, 250, 0.06);
}
.reading-hover-translation-label {
  flex: 0 0 auto;
  color: var(--moon-opacity-60);
  font: 0.72rem/1.4 sans-serif;
}
.reading-hover-translation-source {
  font-family: 'Noto Serif JP', 'Songti SC', 'STSong', 'SimSun', serif;
}
.reading-hover-audio {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 1px solid var(--white-opacity-15);
  border-radius: 4px;
  padding: 0.18rem 0.45rem;
  background: transparent;
  color: var(--moon-opacity-70);
  font: 0.75rem/1.3 sans-serif;
  cursor: pointer;
}
.reading-inline-audio {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.35rem;
  height: 1.35rem;
  margin-left: 0.3rem;
  padding: 0;
  border: 1px solid var(--primary-opacity-30);
  border-radius: 50%;
  background: var(--primary-opacity-10);
  color: var(--primary-opacity-100);
  cursor: pointer;
  vertical-align: baseline;
}
.reading-inline-audio:hover:not(:disabled),
.reading-inline-audio:focus-visible:not(:disabled) {
  background: var(--primary-opacity-20);
  outline: none;
}
.reading-inline-audio:disabled {
  cursor: default;
  opacity: 0.5;
}
.reading-hover-audio:hover:not(:disabled),
.reading-hover-audio:focus-visible:not(:disabled) {
  border-color: var(--primary-opacity-50);
  color: var(--primary-opacity-100);
  outline: none;
}
.reading-hover-audio--ready {
  border-color: var(--primary-opacity-40);
  background: var(--primary-opacity-10);
  color: var(--primary-opacity-100);
}
.reading-hover-audio:disabled {
  cursor: default;
  opacity: 0.58;
}
</style>
