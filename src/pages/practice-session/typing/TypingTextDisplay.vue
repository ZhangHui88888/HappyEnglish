<script setup lang="ts">
/**
 * Text of a normal run: typed characters (right or wrong), the current one and the rest.
 * Lines break only between words; a long text scrolls inside its box and keeps the current
 * character in view.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { characterStatus, type TypingState } from 'src/services/practice/typing/typing-engine';

const props = defineProps<{ state: TypingState }>();

const { t } = useI18n();
const box = ref<HTMLElement | null>(null);

interface Chunk {
  start: number;
  text: string;
}

/** Each word with the space after it. */
const chunks = computed<Chunk[]>(() => {
  const text = props.state.text;
  const result: Chunk[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== ' ' && index < text.length - 1) continue;
    result.push({ start, text: text.slice(start, index + 1) });
    start = index + 1;
  }
  return result;
});

const classOf = (index: number): string =>
  `typing-text__char--${characterStatus(props.state, index)}`;

watch(
  () => props.state.typed.length,
  async () => {
    await nextTick();
    const current = box.value?.querySelector('.typing-text__char--current');
    if (current instanceof HTMLElement && typeof current.scrollIntoView === 'function') {
      current.scrollIntoView({ block: 'nearest' });
    }
  },
);
</script>

<template>
  <div
    ref="box"
    class="typing-text"
    role="group"
    lang="en"
    :aria-label="t('practice.typing.session.textLabel')"
  >
    <span v-for="chunk in chunks" :key="chunk.start" class="typing-text__word">
      <span
        v-for="(character, offset) in chunk.text"
        :key="offset"
        class="typing-text__char"
        :class="classOf(chunk.start + offset)"
        >{{ character }}</span
      >
    </span>
  </div>
</template>

<style scoped>
.typing-text {
  max-height: 14rem;
  padding: 1rem 1.25rem;
  overflow-y: auto;
  font-family: 'JetBrains Mono', 'SF Mono', Menlo, Consolas, monospace;
  font-size: 1.3rem;
  line-height: 2.1;
}

.typing-text__word {
  display: inline-block;
  max-width: 100%;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.typing-text__char {
  border-radius: 3px;
}

.typing-text__char--pending {
  color: var(--ui-muted);
}

.typing-text__char--correct {
  color: rgb(var(--ui-ink));
}

.typing-text__char--wrong {
  background: var(--color-danger-opacity-15);
  color: var(--color-danger);
  text-decoration: underline wavy var(--color-danger);
  text-underline-offset: 0.3em;
}

.typing-text__char--current {
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: rgb(var(--ui-ink));
  box-shadow: inset 0 -3px 0 var(--ui-accent);
  animation: typing-caret 1.1s steps(1) infinite;
}

@keyframes typing-caret {
  50% {
    box-shadow: inset 0 -3px 0 transparent;
  }
}

@media (max-width: 600px) {
  .typing-text {
    padding: 0.75rem 0.9rem;
    font-size: 1.08rem;
    line-height: 1.95;
  }
}

@media (prefers-reduced-motion: reduce) {
  .typing-text__char--current {
    animation: none;
  }
}
</style>
