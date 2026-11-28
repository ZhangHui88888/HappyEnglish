/**
 * What the marking and dictation stages share: the sentence audio actions and the inline text of
 * a failed answer request.
 */
import { computed, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { practiceErrorKey } from 'src/services/practice-error';
import type { ListeningRun } from './listening-run';

interface StageActions {
  replay: () => void;
  slow: () => void;
  stop: () => void;
  /** `''` while the last answer request did not fail. */
  errorText: ComputedRef<string>;
}

export function useStageActions(run: ListeningRun): StageActions {
  const { t } = useI18n();
  const { error } = run.answers;
  return {
    replay: () => void run.audio.play(),
    slow: () => void run.audio.play({ slow: true }),
    stop: () => run.audio.stop(),
    errorText: computed(() => (error.value === undefined ? '' : t(practiceErrorKey(error.value)))),
  };
}
