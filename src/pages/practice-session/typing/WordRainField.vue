<script setup lang="ts">
/**
 * Playing field of the word-rain game: words in their lanes at their height, the typed part
 * of the locked word highlighted, words close to the ground marked, and a short shake when a
 * word lands (none with prefers-reduced-motion).
 */
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RainWord } from 'src/services/practice/typing/word-rain-types';

const props = defineProps<{
  words: readonly RainWord[];
  lanes: number;
  targetId: number | null;
  /** Words that reached the ground so far. */
  misses: number;
}>();

const { t } = useI18n();
const shaking = ref(false);

/** A word this far down is about to land. */
const LOW_PROGRESS = 0.8;
const EDGE_GAP = '2%';

watch(
  () => props.misses,
  (misses, previous) => {
    if (misses > previous) shaking.value = true;
  },
);

/** Outer lanes hug the edges, so long words stay inside the field. */
function laneStyle(lane: number): Record<string, string> {
  if (lane <= 0) return { left: EDGE_GAP };
  if (lane >= props.lanes - 1) return { right: EDGE_GAP };
  const center = ((lane + 0.5) / props.lanes) * 100;
  return { left: `${String(center)}%`, transform: 'translateX(-50%)' };
}

const wordStyle = (word: RainWord): Record<string, string> => ({
  ...laneStyle(word.lane),
  top: `calc(${String(Math.min(word.progress, 1))} * (100% - 2.4rem))`,
});

const wordClass = (word: RainWord): Record<string, boolean> => ({
  'rain-field__word--target': word.id === props.targetId,
  'rain-field__word--low': word.progress >= LOW_PROGRESS,
});
</script>

<template>
  <div
    class="rain-field"
    :class="{ 'rain-field--shake': shaking }"
    role="group"
    :aria-label="t('practice.typing.game.field')"
    @animationend="shaking = false"
  >
    <span
      v-for="word in words"
      :key="word.id"
      class="rain-field__word"
      :class="wordClass(word)"
      :style="wordStyle(word)"
      lang="en"
    >
      <span class="rain-field__typed">{{ word.text.slice(0, word.typed) }}</span>
      <span>{{ word.text.slice(word.typed) }}</span>
    </span>
    <div class="rain-field__ground" aria-hidden="true" />
  </div>
</template>

<style scoped>
.rain-field {
  position: relative;
  height: clamp(17rem, 52vh, 30rem);
  overflow: hidden;
  border-radius: inherit;
  background: linear-gradient(var(--ui-card), var(--white-opacity-3));
}

.rain-field--shake {
  animation: rain-field-shake 320ms ease-in-out;
}

@keyframes rain-field-shake {
  20%,
  60% {
    transform: translateX(-6px);
  }

  40%,
  80% {
    transform: translateX(6px);
  }
}

.rain-field__word {
  position: absolute;
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  background: var(--ui-panel);
  color: rgb(var(--ui-ink));
  font-family: 'JetBrains Mono', 'SF Mono', Menlo, Consolas, monospace;
  font-size: clamp(0.85rem, 2.4vw, 1.1rem);
  line-height: 1.5;
  white-space: nowrap;
}

.rain-field__word--low {
  border-color: var(--color-danger);
}

.rain-field__word--target {
  border-color: var(--ui-accent);
  box-shadow: 0 0 0 2px rgb(var(--ui-accent-rgb) / 15%);
}

.rain-field__typed {
  color: var(--ui-accent);
  font-weight: 650;
}

.rain-field__ground {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 0.35rem;
  background: var(--color-danger-opacity-15);
}

@media (prefers-reduced-motion: reduce) {
  .rain-field--shake {
    animation: none;
  }
}
</style>
