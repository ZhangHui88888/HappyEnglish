<script setup lang="ts">
/**
 * Result of a typing run: speed, accuracy, characters, errors, time (score and level for the
 * game), the IELTS speed goal, whether the run was saved, and "again" / "back".
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { practiceErrorKey } from 'src/services/practice-error';
import type { TypingResult } from 'src/services/practice/typing/typing-result';
import { IELTS_TYPING_GOAL_WPM } from 'src/services/practice/typing/typing-stats';
import TypingFigureRow from './TypingFigureRow.vue';
import TypingStatTile from './TypingStatTile.vue';
import { useTypingFigures } from './typing-figures';
import type { SaveState } from './typing-run';

const props = defineProps<{
  result: TypingResult;
  saveState: SaveState;
  saveError?: unknown;
}>();

const emit = defineEmits<{ again: []; back: []; retry: [] }>();

const { t } = useI18n();
const figuresOf = useTypingFigures();

/** A game the learner finished with lives left was stopped, not lost. */
const title = computed(() => {
  if (props.result.mode !== 'game') return t('practice.typing.result.titleNormal');
  return props.result.stopped
    ? t('practice.typing.result.titleStopped')
    : t('practice.typing.result.titleGame');
});
const figures = computed(() => figuresOf(props.result));
const goalReached = computed(() => props.result.wpm >= IELTS_TYPING_GOAL_WPM);
const goalText = computed(() =>
  goalReached.value
    ? t('practice.typing.result.goalReached', { count: IELTS_TYPING_GOAL_WPM })
    : t('practice.typing.result.goalMissing', {
        count: IELTS_TYPING_GOAL_WPM,
        missing: IELTS_TYPING_GOAL_WPM - props.result.wpm,
      }),
);

const SAVE_ICONS: Record<SaveState, string> = {
  idle: '',
  saving: 'pi pi-spin pi-spinner',
  saved: 'pi pi-check-circle',
  failed: 'pi pi-exclamation-triangle',
  skipped: 'pi pi-info-circle',
};

const saveMessage = computed(() => {
  if (props.saveState === 'failed') return t(practiceErrorKey(props.saveError));
  if (props.saveState === 'saving') return t('practice.typing.result.saving');
  if (props.saveState === 'saved') return t('practice.typing.result.saved');
  return props.saveState === 'skipped' ? t('practice.typing.result.notSaved') : '';
});
</script>

<template>
  <section class="typing-result" :aria-label="title">
    <h2 class="typing-result__title">{{ title }}</h2>
    <TypingFigureRow>
      <TypingStatTile
        v-for="figure in figures"
        :key="figure.key"
        :label="figure.label"
        :value="figure.value"
      />
    </TypingFigureRow>
    <p class="typing-result__goal" :class="{ 'typing-result__goal--reached': goalReached }">
      <i class="pi pi-flag" aria-hidden="true" />
      <span>{{ goalText }}</span>
    </p>
    <p
      v-if="saveMessage"
      class="typing-result__save"
      :class="`typing-result__save--${saveState}`"
      :role="saveState === 'failed' ? 'alert' : 'status'"
    >
      <i :class="SAVE_ICONS[saveState]" aria-hidden="true" />
      <span>{{ saveMessage }}</span>
      <Button
        v-if="saveState === 'failed'"
        size="small"
        text
        icon="pi pi-refresh"
        :label="t('practice.common.actions.retry')"
        @click="emit('retry')"
      />
    </p>
    <div class="typing-result__actions">
      <Button
        icon="pi pi-replay"
        :label="t('practice.typing.result.again')"
        @click="emit('again')"
      />
      <Button
        icon="pi pi-arrow-left"
        :label="t('practice.common.actions.back')"
        severity="secondary"
        outlined
        @click="emit('back')"
      />
    </div>
  </section>
</template>

<style scoped>
.typing-result {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
}

.typing-result__title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 650;
}

.typing-result__goal {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.6rem 0.8rem;
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
  font-size: 0.88rem;
}

.typing-result__goal--reached {
  background: var(--color-success-opacity-12);
  color: var(--color-success);
}

.typing-result__save {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.5rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
}

.typing-result__save--saved {
  color: var(--color-success);
}

.typing-result__save--failed {
  color: var(--color-danger);
}

.typing-result__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
