/**
 * The "word rain" game inside a typing run: holds the game state and drives it with a
 * `requestAnimationFrame` loop that runs only while the game is on and the run is not paused
 * (the run pauses when the page is hidden). Sounds follow the game's events.
 */
import { onScopeDispose, ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import type { SoundEffects } from 'src/composables/practice/sessions/useSoundEffects';
import {
  backspaceRain,
  createRain,
  endRain,
  releaseTarget,
  tickRain,
  typeRain,
} from 'src/services/practice/typing/word-rain-engine';
import { lanesForWidth } from 'src/services/practice/typing/word-rain-rules';
import type {
  RainEvent,
  RainSettings,
  RainState,
  RainUpdate,
} from 'src/services/practice/typing/word-rain-types';
import type { ControllerHooks } from './normal-controller';

export interface RainController {
  state: ShallowRef<RainState | null>;
  /** Grows by one for every word that reaches the ground (the field shakes). */
  misses: Ref<number>;
  load: (pool: readonly string[]) => void;
  type: (characters: string) => void;
  erase: (count: number) => void;
  eraseWord: () => void;
  /** Ends the game now (the Finish button). */
  finish: () => void;
  /** The run's pause state changed: start or stop the frame loop. */
  sync: () => void;
}

const SOUNDS: Partial<Record<RainEvent, keyof SoundEffects>> = {
  hit: 'key',
  clear: 'correct',
  miss: 'wrong',
  over: 'complete',
};

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Settings of a new game: lanes from the window width, slower words for reduced motion. */
function newGameSettings(): RainSettings {
  return {
    lanes: lanesForWidth(window.innerWidth),
    slowMotion: prefersReducedMotion(),
    seed: Date.now() % 2_147_483_647,
  };
}

export function createRainController(hooks: ControllerHooks): RainController {
  const state = shallowRef<RainState | null>(null);
  const misses = ref(0);
  let frame: number | null = null;
  let lastFrameAt: number | null = null;

  const running = (): boolean => state.value !== null && !state.value.over && !hooks.isPaused();

  function stopLoop(): void {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    lastFrameAt = null;
  }

  function react(event: RainEvent): void {
    if (event === 'miss') misses.value += 1;
    const sound = SOUNDS[event];
    if (sound) hooks.sounds[sound]();
  }

  function handle(update: RainUpdate): void {
    const wasOver = state.value?.over ?? true;
    state.value = update.state;
    update.events.forEach(react);
    if (update.state.over && !wasOver) {
      stopLoop();
      hooks.onFinish();
    }
  }

  function onFrame(time: number): void {
    frame = null;
    const current = state.value;
    if (!current || !running()) return;
    const step = lastFrameAt === null ? 0 : time - lastFrameAt;
    lastFrameAt = time;
    handle(tickRain(current, step));
    if (running()) frame = window.requestAnimationFrame(onFrame);
  }

  function sync(): void {
    if (!running()) stopLoop();
    else if (frame === null) frame = window.requestAnimationFrame(onFrame);
  }

  function update(change: (current: RainState) => RainUpdate): void {
    const current = state.value;
    if (current) handle(change(current));
  }

  onScopeDispose(stopLoop);

  return {
    state,
    misses,
    load: (pool) => {
      stopLoop();
      state.value = createRain(pool, newGameSettings());
      sync();
    },
    type: (characters) => {
      for (const character of characters) update((current) => typeRain(current, character));
    },
    erase: (count) => {
      for (let step = 0; step < count; step += 1) update(backspaceRain);
    },
    eraseWord: () => update(releaseTarget),
    finish: () => update((current) => ({ state: endRain(current), events: [] })),
    sync,
  };
}
