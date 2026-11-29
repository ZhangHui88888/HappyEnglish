<script setup lang="ts">
/**
 * A read-only look at the word answered before the current one (SPEC 6.9 "previous word"). It
 * replaces the current step while it is open, so its close button takes the focus.
 */
import { computed, onMounted, useId, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DictionaryAccent } from 'src/models/learning';
import type { PreviousEntry } from 'src/services/practice/sessions/word-session-progress';
import WordRevealPanel from './WordRevealPanel.vue';

const props = defineProps<{
  entry: PreviousEntry;
  accent: DictionaryAccent;
  showSyllables: boolean;
  showExample: boolean;
}>();
const emit = defineEmits<{ close: []; play: [accent: DictionaryAccent]; playExample: [] }>();

const { t } = useI18n();
const titleId = useId();
const panel = useTemplateRef<HTMLElement>('panel');

onMounted(() => {
  panel.value
    ?.querySelector<HTMLElement>('.word-previous-panel__close')
    ?.focus({ preventScroll: true });
});

const verdict = computed(() =>
  t(props.entry.isCorrect ? 'practice.common.labels.correct' : 'practice.common.labels.wrong'),
);
const wrongAnswer = computed(() => (props.entry.isCorrect ? '' : props.entry.answer));
</script>

<template>
  <section ref="panel" class="word-previous-panel" :aria-labelledby="titleId">
    <header class="word-previous-panel__header">
      <h2 :id="titleId" class="word-previous-panel__title">
        {{ t('practice.session.actions.previous') }}
      </h2>
      <span
        class="word-previous-panel__verdict"
        :class="{ 'word-previous-panel__verdict--wrong': !entry.isCorrect }"
      >
        {{ verdict }}
      </span>
      <Button
        class="word-previous-panel__close"
        icon="pi pi-times"
        text
        rounded
        size="small"
        severity="secondary"
        :aria-label="t('practice.common.actions.close')"
        @click="emit('close')"
      />
    </header>
    <WordRevealPanel
      :word="entry.word"
      :accent="accent"
      :show-syllables="showSyllables"
      :show-example="showExample"
      :wrong-answer="wrongAnswer"
      @play="emit('play', $event)"
      @play-example="emit('playExample')"
    />
  </section>
</template>

<style scoped>
.word-previous-panel {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  width: min(100%, 36rem);
}

.word-previous-panel__header {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.word-previous-panel__title {
  flex: 1 1 auto;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  font-weight: 600;
  text-align: left;
}

.word-previous-panel__verdict {
  color: var(--color-success);
  font-size: 0.8rem;
}

.word-previous-panel__verdict--wrong {
  color: var(--color-danger);
}
</style>
