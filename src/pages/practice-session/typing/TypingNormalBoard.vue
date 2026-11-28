<script setup lang="ts">
/**
 * Normal typing mode: live speed / accuracy / time / errors, the text with the typing marked,
 * the IELTS speed line and the on-screen keyboard showing the next key.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { nextCharacter, typingStats } from 'src/services/practice/typing/typing-engine';
import { clockElapsed, IELTS_TYPING_GOAL_WPM } from 'src/services/practice/typing/typing-stats';
import { TYPING_TEXT_LIMITS } from 'src/services/practice/typing/typing-text';
import TypingFigureRow from './TypingFigureRow.vue';
import TypingKeyboard from './TypingKeyboard.vue';
import TypingStage from './TypingStage.vue';
import TypingStatTile from './TypingStatTile.vue';
import TypingTextDisplay from './TypingTextDisplay.vue';
import type { NormalController } from './normal-controller';
import { useTypingFigures } from './typing-figures';
import type { TypingRun } from './typing-run';

const props = defineProps<{ run: TypingRun; controller: NormalController; shortened: boolean }>();

const { t } = useI18n();
const figuresOf = useTypingFigures();

const state = computed(() => props.controller.state.value);
const figures = computed(() => {
  const current = state.value;
  if (!current) return [];
  const elapsed = clockElapsed(props.controller.clock.value, props.controller.now.value);
  return figuresOf(typingStats(current, elapsed));
});
const started = computed(() => (state.value?.typed ?? '') !== '');
const next = computed(() => (state.value ? nextCharacter(state.value) : undefined));
</script>

<template>
  <div class="typing-normal">
    <TypingFigureRow>
      <TypingStatTile
        v-for="figure in figures"
        :key="figure.key"
        :label="figure.label"
        :value="figure.value"
      />
    </TypingFigureRow>
    <TypingStage
      :run="run"
      autofocus
      @type="controller.type"
      @erase="controller.erase"
      @erase-word="controller.eraseWord"
    >
      <TypingTextDisplay v-if="state" :state="state" />
    </TypingStage>
    <p class="typing-normal__goal">
      <i class="pi pi-flag" aria-hidden="true" />
      <span>{{ t('practice.typing.session.ieltsGoal', { count: IELTS_TYPING_GOAL_WPM }) }}</span>
    </p>
    <p v-if="!started" class="typing-normal__note">{{ t('practice.typing.session.startHint') }}</p>
    <p v-if="shortened" class="typing-normal__note">
      {{ t('practice.typing.session.shortened', { count: TYPING_TEXT_LIMITS.runLength }) }}
    </p>
    <TypingKeyboard :next-character="next" />
  </div>
</template>

<style scoped>
.typing-normal {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.typing-normal__goal {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0;
  color: var(--ui-accent);
  font-size: 0.85rem;
}

.typing-normal__note {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
}
</style>
