<script setup lang="ts">
import { computed } from 'vue';
import type { SentenceCue, WordSelectionContext } from 'src/models/learning';
import { useReaderStore } from 'src/stores/reader';

const reader = useReaderStore();

const props = defineProps<{
  paragraphId: string;
  text: string;
  ieltsForms: Set<string>;
  textOffset?: number | undefined;
  selectedRange?: { start: number; end: number } | undefined;
  activeCue?: SentenceCue | null | undefined;
  cues?: SentenceCue[] | undefined;
}>();

const emit = defineEmits<{
  wordClick: [event: MouseEvent, context: WordSelectionContext];
  playSentence: [cue: SentenceCue];
}>();

interface TextNode {
  text: string;
  start: number;
  end: number;
  isWord: boolean;
  normalized: string;
  cue?: SentenceCue;
}

const nodes = computed<TextNode[]>(() => {
  const output: TextNode[] = [];
  const textOffset = props.textOffset ?? 0;
  const regex = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let cursor = 0;
  for (const match of props.text.matchAll(regex)) {
    const start = match.index;
    if (start > cursor) {
      output.push({
        text: props.text.slice(cursor, start),
        start: cursor + textOffset,
        end: start + textOffset,
        isWord: false,
        normalized: '',
      });
    }
    const text = match[0];
    output.push({
      text,
      start: start + textOffset,
      end: start + text.length + textOffset,
      isWord: true,
      normalized: text.toLowerCase().replace(/[’]/g, "'"),
    });
    cursor = start + text.length;
  }
  if (cursor < props.text.length) {
    output.push({
      text: props.text.slice(cursor),
      start: cursor + textOffset,
      end: props.text.length + textOffset,
      isWord: false,
      normalized: '',
    });
  }
  for (const cue of props.cues ?? []) {
    // Each instance may render only one sentence but receive cues for the whole paragraph.
    // Attach a button only when this fragment contains the cue's end.
    if (
      cue.paragraphId !== props.paragraphId ||
      cue.targetEnd <= textOffset ||
      cue.targetEnd > textOffset + props.text.length
    )
      continue;
    const lastNode = [...output]
      .reverse()
      .find((node) => node.end > cue.targetStart && node.end <= cue.targetEnd);
    if (lastNode) lastNode.cue = cue;
  }
  return output;
});

const overlaps = (start: number, end: number, range?: { start: number; end: number }) =>
  Boolean(range && start < range.end && end > range.start);

// Draw the spoken range once, including spaces and punctuation, so line wraps stay continuous.
const runs = computed(() => {
  const cue = props.activeCue;
  const range =
    cue?.paragraphId === props.paragraphId
      ? { start: cue.targetStart, end: cue.targetEnd }
      : undefined;
  const output: { spoken: boolean; nodes: TextNode[] }[] = [];
  for (const node of nodes.value) {
    const spoken = overlaps(node.start, node.end, range);
    const previous = output[output.length - 1];
    if (previous?.spoken === spoken) previous.nodes.push(node);
    else output.push({ spoken, nodes: [node] });
  }
  return output;
});

const sentenceFor = (node: TextNode): string => {
  const cue = (props.cues ?? []).find(
    (item) => node.start >= item.targetStart && node.end <= item.targetEnd,
  );
  return cue?.text ?? props.text;
};
const wordClick = (event: MouseEvent, node: TextNode) => {
  const context = {
    paragraphId: props.paragraphId,
    word: node.text,
    targetStart: node.start,
    targetEnd: node.end,
    sentenceText: sentenceFor(node),
  };
  emit('wordClick', event, context);
};
</script>

<template>
  <span class="learning-text">
    <span
      v-for="(run, runIndex) in runs"
      :key="runIndex"
      :class="{ 'learning-sentence-active': run.spoken }"
    >
      <template v-for="(node, index) in run.nodes" :key="`${node.start}-${index}`">
        <button
          v-if="node.isWord"
          type="button"
          class="learning-word"
          :class="{
            'learning-word--ielts': reader.highlightVocabulary && ieltsForms.has(node.normalized),
            'learning-word--selected': overlaps(node.start, node.end, selectedRange),
          }"
          :aria-label="`查询单词 ${node.text}`"
          @click.stop="wordClick($event, node)"
          @keydown.enter.stop
        >
          {{ node.text }}
        </button>
        <span v-else>{{ node.text }}</span>
        <button
          v-if="node.cue"
          type="button"
          class="sentence-audio-button"
          title="播放这一句"
          :aria-label="`播放句子：${node.cue.text}`"
          @click.stop="emit('playSentence', node.cue)"
        >
          <i class="pi pi-volume-up" />
        </button>
      </template>
    </span>
  </span>
</template>

<style scoped>
.learning-word {
  appearance: none;
  border: 0;
  padding: 0 0.04em;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 1.2;
  cursor: pointer;
  border-radius: 0.12em;
}
.learning-word:hover,
.learning-word:focus-visible {
  color: var(--primary-opacity-100);
  background: var(--primary-opacity-15);
  outline: none;
}
.learning-word--ielts {
  color: var(--color-danger, #f87171);
  background: rgba(239, 68, 68, 0.12);
}
.learning-word--ielts:hover,
.learning-word--ielts:focus-visible {
  color: var(--color-danger, #f87171);
  background: rgba(239, 68, 68, 0.2);
}
.learning-word:focus-visible {
  outline: 1px solid currentColor;
  outline-offset: 2px;
}
.learning-word--selected {
  background: rgba(245, 158, 11, 0.24);
}
.learning-sentence-active {
  background: rgba(96, 165, 250, 0.18);
  border-radius: 0.18em;
  padding-block: 0.08em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.sentence-audio-button {
  border: 0;
  margin-left: 0.3rem;
  padding: 0.1rem 0.2rem;
  background: transparent;
  color: var(--moon-opacity-60);
  cursor: pointer;
  vertical-align: baseline;
}
.sentence-audio-button:hover,
.sentence-audio-button:focus-visible {
  color: var(--primary-opacity-100);
  outline: 1px solid var(--primary-opacity-40);
  border-radius: 4px;
}
</style>
