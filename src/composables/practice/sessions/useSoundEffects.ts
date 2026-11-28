/**
 * Short synthesised feedback sounds (key press, right, wrong, session complete) through the
 * Web Audio API, following the sound preferences. The AudioContext is created on the first
 * user gesture (browsers refuse, with a console warning, to start one earlier); until then,
 * and where Web Audio is missing, every sound is silent.
 */
import { onScopeDispose } from 'vue';
import type { PracticeSoundPreferences } from 'src/models/practice-preferences';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

/** Members are plain functions: destructuring them is safe. */
export interface SoundEffects {
  /** A key press (sound preference `keySound`). */
  key: () => void;
  /** A right answer (`resultSound`). */
  correct: () => void;
  /** A wrong answer (`resultSound`). */
  wrong: () => void;
  /** The session is complete (`completeSound`). */
  complete: () => void;
}

type SoundName = keyof SoundEffects;

interface Tone {
  frequency: number;
  /** Seconds after the sound starts. */
  offset: number;
  duration: number;
  type: OscillatorType;
  /** Peak gain at volume 1. */
  peak: number;
}

const tone = (
  frequency: number,
  offset: number,
  duration: number,
  type: OscillatorType,
  peak: number,
): Tone => ({ frequency, offset, duration, type, peak });

const SOUNDS: Record<SoundName, readonly Tone[]> = {
  key: [tone(1400, 0, 0.03, 'square', 0.12)],
  correct: [tone(880, 0, 0.09, 'sine', 0.5), tone(1320, 0.08, 0.14, 'sine', 0.5)],
  wrong: [tone(220, 0, 0.12, 'sawtooth', 0.25), tone(165, 0.1, 0.2, 'sawtooth', 0.25)],
  complete: [
    tone(523.25, 0, 0.16, 'triangle', 0.45),
    tone(659.25, 0.12, 0.16, 'triangle', 0.45),
    tone(783.99, 0.24, 0.16, 'triangle', 0.45),
    tone(1046.5, 0.36, 0.32, 'triangle', 0.45),
  ],
};

type SoundSwitch = keyof Pick<
  PracticeSoundPreferences,
  'keySound' | 'resultSound' | 'completeSound'
>;

const SWITCHES: Record<SoundName, SoundSwitch> = {
  key: 'keySound',
  correct: 'resultSound',
  wrong: 'resultSound',
  complete: 'completeSound',
};

/** Gain ramps cannot reach 0; this is inaudible. */
const SILENCE = 0.0001;
const ATTACK_SECONDS = 0.01;

type AudioContextConstructor = new () => AudioContext;

function createContext(): AudioContext | null {
  const scope = window as unknown as Partial<
    Record<'AudioContext' | 'webkitAudioContext', AudioContextConstructor>
  >;
  const Context = scope.AudioContext ?? scope.webkitAudioContext;
  if (!Context) return null;
  try {
    return new Context();
  } catch {
    // Too many contexts or a blocked audio device: stay silent.
    return null;
  }
}

/**
 * Events that count as a user gesture for audio (HTML "activation-triggering input event"):
 * a key other than Escape, a mouse button going down, a touch or pen lifting.
 */
function isGesture(event: Event): boolean {
  if (event.type === 'keydown') return (event as KeyboardEvent).key !== 'Escape';
  const touchLike = ['touch', 'pen'].includes((event as PointerEvent).pointerType);
  return event.type === 'pointerdown' ? !touchLike : touchLike;
}

function scheduleTone(context: AudioContext, sound: Tone, volume: number): void {
  const start = context.currentTime + sound.offset;
  const end = start + sound.duration;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = sound.type;
  oscillator.frequency.setValueAtTime(sound.frequency, start);
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(SILENCE, sound.peak * volume),
    start + ATTACK_SECONDS,
  );
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.addEventListener('ended', () => {
    oscillator.disconnect();
    gain.disconnect();
  });
  oscillator.start(start);
  oscillator.stop(end + ATTACK_SECONDS);
}

const GESTURE_EVENTS = ['pointerdown', 'pointerup', 'keydown'] as const;

export function useSoundEffects(): SoundEffects {
  const store = usePracticePreferencesStore();
  let context: AudioContext | null = null;
  let unavailable = false;

  function unlock(event: Event): void {
    if (unavailable || !isGesture(event)) return;
    context ??= createContext();
    if (!context) {
      unavailable = true;
      return;
    }
    if (context.state === 'suspended') {
      context.resume().catch(() => {
        // Resuming may fail until a later gesture; that gesture tries again.
      });
    }
  }

  function play(name: SoundName): void {
    const preferences = store.preferences.sound;
    if (!context || !preferences[SWITCHES[name]] || preferences.volume <= 0) return;
    for (const sound of SOUNDS[name]) scheduleTone(context, sound, preferences.volume);
  }

  for (const type of GESTURE_EVENTS) window.addEventListener(type, unlock, true);
  onScopeDispose(() => {
    for (const type of GESTURE_EVENTS) window.removeEventListener(type, unlock, true);
    context?.close().catch(() => {
      // The context is dropped either way.
    });
    context = null;
  });

  return {
    key: () => play('key'),
    correct: () => play('correct'),
    wrong: () => play('wrong'),
    complete: () => play('complete'),
  };
}
