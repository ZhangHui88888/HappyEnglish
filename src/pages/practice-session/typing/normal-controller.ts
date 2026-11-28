/**
 * Normal typing mode inside a typing run: holds the engine state and the run clock, applies
 * typed input and tells the run when the text is done. The clock starts with the first
 * character and stands while the run is paused or finished.
 */
import { onScopeDispose, ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import type { SoundEffects } from 'src/composables/practice/sessions/useSoundEffects';
import {
  createTypingState,
  deleteBackward,
  deleteWordBackward,
  finishTyping,
  typeCharacters,
  type TypingState,
} from 'src/services/practice/typing/typing-engine';
import {
  clockElapsed,
  IDLE_CLOCK,
  setClockRunning,
  type TypingClock,
} from 'src/services/practice/typing/typing-stats';

/** What a mode controller needs from its run. */
export interface ControllerHooks {
  isPaused: () => boolean;
  sounds: SoundEffects;
  /** The run is over (text done, game lost or the learner finished). Called once. */
  onFinish: () => void;
}

export interface NormalController {
  state: ShallowRef<TypingState | null>;
  clock: ShallowRef<TypingClock>;
  /** Refreshed several times a second while the clock runs, for the live readout. */
  now: Ref<number>;
  load: (text: string) => void;
  type: (characters: string) => void;
  erase: (count: number) => void;
  eraseWord: () => void;
  /** Ends the run now (the Finish button). */
  finish: () => void;
  /** The run's pause state changed: start or stop the clock. */
  sync: () => void;
  /** Time on the run clock now. */
  elapsed: () => number;
}

const TICK_MS = 250;

export function createNormalController(hooks: ControllerHooks): NormalController {
  const state = shallowRef<TypingState | null>(null);
  const clock = shallowRef<TypingClock>(IDLE_CLOCK);
  const now = ref(Date.now());

  const shouldRun = (current: TypingState | null): boolean =>
    current !== null && current.typed !== '' && !current.finished && !hooks.isPaused();

  function sync(): void {
    const time = Date.now();
    now.value = time;
    clock.value = setClockRunning(clock.value, shouldRun(state.value), time);
  }

  function update(change: (current: TypingState) => TypingState): void {
    const current = state.value;
    if (!current) return;
    const next = change(current);
    state.value = next;
    sync();
    if (next.finished && !current.finished) hooks.onFinish();
  }

  const ticker = setInterval(() => {
    if (clock.value.runningSince !== null) now.value = Date.now();
  }, TICK_MS);
  onScopeDispose(() => clearInterval(ticker));

  return {
    state,
    clock,
    now,
    load: (text) => {
      state.value = createTypingState(text);
      clock.value = IDLE_CLOCK;
    },
    type: (characters) => {
      update((current) => typeCharacters(current, characters));
      hooks.sounds.key();
    },
    erase: (count) => update((current) => deleteBackward(current, count)),
    eraseWord: () => update(deleteWordBackward),
    finish: () => update(finishTyping),
    sync,
    elapsed: () => clockElapsed(clock.value, Date.now()),
  };
}
