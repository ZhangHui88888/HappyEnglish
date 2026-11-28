/**
 * A typing run in the run registry (SPEC rule 18): the loaded text, the mode controller, the
 * pause reasons, the result and its single save survive a layout switch, which re-creates the
 * session view. The view acquires the run on mount and releases it on exit or "again".
 */
import {
  effectScope,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type Ref,
  type ShallowRef,
} from 'vue';
import type { TypingTarget } from 'src/composables/practice/shared/usePracticeNavigation';
import { useActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import { useSoundEffects } from 'src/composables/practice/sessions/useSoundEffects';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { PracticeApi } from 'src/services/practice-api';
import { acquireRun, releaseRun, type PracticeRun } from 'src/services/practice/shared/active-runs';
import {
  activitySessionInput,
  isWorthSaving,
  normalResult,
  rainResult,
  type TypingResult,
} from 'src/services/practice/typing/typing-result';
import { typingRunKey } from 'src/services/practice/typing/typing-target';
import { toLocalDate } from 'src/utils/practice-dates';
import { createNormalController, type NormalController } from './normal-controller';
import { createRainController, type RainController } from './rain-controller';
import { loadTypingMaterial, type TypingMaterial } from './typing-material';

/** Why the run stands: the game has not started, Escape, the input lost focus, an IME composes. */
type TypingPause = 'start' | 'user' | 'focus' | 'ime';
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'skipped';

export interface TypingRun extends PracticeRun {
  target: TypingTarget;
  material: AsyncResource<TypingMaterial>;
  pauses: Ref<TypingPause[]>;
  /** The controller of the run's mode; the other one is `null`. */
  normal: NormalController | null;
  rain: RainController | null;
  result: ShallowRef<TypingResult | null>;
  saveState: Ref<SaveState>;
  saveError: Ref<unknown>;
  setPause: (reason: TypingPause, active: boolean) => void;
  /** Escape: pause a running run, resume a paused one. */
  togglePause: () => void;
  /** Input or a click: counts toward the active study time. */
  markActive: () => void;
  finish: () => void;
  /** Stores the result once (`title` = the source's name); a failed save may be retried. */
  save: (title: string) => Promise<void>;
}

const BUSY_SAVE_STATES: readonly SaveState[] = ['saving', 'saved', 'skipped'];

function buildRun(target: TypingTarget): Omit<TypingRun, 'dispose'> {
  const pauses = ref<TypingPause[]>(target.mode === 'game' ? ['start'] : []);
  const result = shallowRef<TypingResult | null>(null);
  const saveState = ref<SaveState>('idle');
  const saveError = ref<unknown>();
  const timer = useActiveTimer();
  const hooks = { isPaused: () => pauses.value.length > 0, sounds: useSoundEffects(), onFinish };
  const normal = target.mode === 'normal' ? createNormalController(hooks) : null;
  const rain = target.mode === 'game' ? createRainController(hooks) : null;
  const material = useAsyncResource(() => loadTypingMaterial(target));

  function onFinish(): void {
    const activeMs = timer.takeDelta();
    const normalState = normal?.state.value;
    const rainState = rain?.state.value;
    if (normal && normalState) result.value = normalResult(normalState, normal.elapsed(), activeMs);
    else if (rainState) result.value = rainResult(rainState, activeMs);
    pauses.value = [];
  }

  function setPause(reason: TypingPause, active: boolean): void {
    if (pauses.value.includes(reason) === active) return;
    pauses.value = active
      ? [...pauses.value, reason]
      : pauses.value.filter((entry) => entry !== reason);
    normal?.sync();
    rain?.sync();
  }

  function togglePause(): void {
    if (result.value || pauses.value.includes('start')) return;
    setPause('user', !pauses.value.includes('user'));
  }

  /** Typing has begun and the run is not over yet. */
  function inProgress(): boolean {
    if (result.value || pauses.value.includes('start')) return false;
    return rain !== null || (normal?.state.value?.typed ?? '') !== '';
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden' && inProgress()) setPause('user', true);
  }

  async function save(title: string): Promise<void> {
    const current = result.value;
    if (!current || BUSY_SAVE_STATES.includes(saveState.value)) return;
    if (!isWorthSaving(current)) {
      saveState.value = 'skipped';
      return;
    }
    saveState.value = 'saving';
    saveError.value = undefined;
    const { materialId } = target;
    const source = material.data.value?.source;
    const context = {
      title,
      localDate: toLocalDate(),
      ...(materialId ? { materialId } : {}),
      ...(source ? { source } : {}),
    };
    try {
      await PracticeApi.startActivitySession(activitySessionInput(current, context));
      saveState.value = 'saved';
    } catch (error) {
      saveError.value = error;
      saveState.value = 'failed';
    }
  }

  watch(
    material.data,
    (loaded) => {
      if (!loaded) return;
      normal?.load(loaded.text.text);
      rain?.load(loaded.pool);
    },
    { flush: 'sync' },
  );
  document.addEventListener('visibilitychange', onVisibilityChange);
  onScopeDispose(() => document.removeEventListener('visibilitychange', onVisibilityChange));

  return {
    target,
    material,
    pauses,
    normal,
    rain,
    result,
    saveState,
    saveError,
    setPause,
    togglePause,
    markActive: timer.markActive,
    finish: () => {
      normal?.finish();
      rain?.finish();
    },
    save,
  };
}

function createTypingRun(target: TypingTarget): TypingRun {
  const scope = effectScope(true);
  const parts = scope.run(() => buildRun(target));
  if (!parts) throw new Error('The typing run could not be created.');
  return { ...parts, dispose: () => scope.stop() };
}

/** The run of `target`, created on first use. */
export function acquireTypingRun(target: TypingTarget): TypingRun {
  return acquireRun(typingRunKey(target), () => createTypingRun(target));
}

export function releaseTypingRun(target: TypingTarget): void {
  releaseRun(typingRunKey(target));
}
