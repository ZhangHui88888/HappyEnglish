/**
 * The session bar's progress for a typing run: share of the text typed in the normal mode,
 * progress towards the next level in the game (its label names the level).
 */
import { computed, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { typingProgress } from 'src/services/practice/typing/typing-engine';
import { RAIN_RULES, rainLevel } from 'src/services/practice/typing/word-rain-rules';
import type { TypingRun } from './typing-run';

interface TypingProgress {
  progress: ComputedRef<number>;
  label: ComputedRef<string>;
}

export function useTypingProgress(run: Ref<TypingRun>): TypingProgress {
  const { t } = useI18n();
  const typing = computed(() => run.value.normal?.state.value ?? null);
  const game = computed(() => run.value.rain?.state.value ?? null);

  const progress = computed(() => {
    if (run.value.result.value) return 1;
    if (typing.value) return typingProgress(typing.value);
    const cleared = game.value?.cleared ?? 0;
    return (cleared % RAIN_RULES.wordsPerLevel) / RAIN_RULES.wordsPerLevel;
  });

  const label = computed(() => {
    if (typing.value) {
      return `${String(typing.value.typed.length)} / ${String(typing.value.text.length)}`;
    }
    return game.value
      ? t('practice.typing.game.levelValue', { level: rainLevel(game.value.cleared) })
      : '';
  });

  return { progress, label };
}
