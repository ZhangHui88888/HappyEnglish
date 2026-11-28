import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import {
  useSoundEffects,
  type SoundEffects,
} from 'src/composables/practice/sessions/useSoundEffects';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

class FakeParam {
  events: Array<[string, number, number]> = [];
  setValueAtTime(value: number, time: number) {
    this.events.push(['set', value, time]);
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.events.push(['ramp', value, time]);
  }
}

class FakeNode extends EventTarget {
  connections: unknown[] = [];
  connect(target: unknown) {
    this.connections.push(target);
    return target;
  }
  disconnect() {
    this.connections = [];
  }
}

class FakeOscillator extends FakeNode {
  type = 'sine';
  frequency = new FakeParam();
  started: number[] = [];
  stopped: number[] = [];
  start(time: number) {
    this.started.push(time);
  }
  stop(time: number) {
    this.stopped.push(time);
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state = 'running';
  currentTime = 10;
  destination = { name: 'destination' };
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  resumes = 0;
  closed = false;

  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  resume() {
    this.resumes += 1;
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    return Promise.resolve();
  }
}

let scope: EffectScope | undefined;

function createSounds(): SoundEffects {
  scope = effectScope(true);
  const sounds = scope.run(() => useSoundEffects());
  if (!sounds) throw new Error('sounds not created');
  return sounds;
}

const context = (): FakeAudioContext | undefined => FakeAudioContext.instances[0];

function pointer(type: 'pointerdown' | 'pointerup', pointerType: string) {
  window.dispatchEvent(new PointerEvent(type, { pointerType }));
}

beforeEach(() => {
  FakeAudioContext.instances = [];
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  scope?.stop();
  scope = undefined;
  vi.unstubAllGlobals();
});

describe('useSoundEffects', () => {
  it('creates no AudioContext before a user gesture and stays silent until then', () => {
    const sounds = createSounds();
    sounds.correct();
    expect(FakeAudioContext.instances).toHaveLength(0);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    pointer('pointerdown', 'touch');
    pointer('pointerup', 'mouse');
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it.each([
    ['a key', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))],
    ['a mouse button', () => pointer('pointerdown', 'mouse')],
    ['a lifted finger', () => pointer('pointerup', 'touch')],
  ])('creates the context on %s, once', (_name, gesture) => {
    createSounds();
    gesture();
    gesture();
    expect(FakeAudioContext.instances).toHaveLength(1);
  });

  it('plays tones through a gain envelope scaled by the volume', () => {
    const sounds = createSounds();
    usePracticePreferencesStore().update('sound', { volume: 0.5 });
    pointer('pointerdown', 'mouse');
    sounds.correct();
    const audio = context()!;
    expect(audio.oscillators).toHaveLength(2);
    const [first] = audio.oscillators;
    expect(first?.frequency.events).toEqual([['set', 880, 10]]);
    expect(first?.started).toEqual([10]);
    expect(first?.connections).toEqual([audio.gains[0]]);
    expect(audio.gains[0]?.connections).toEqual([audio.destination]);
    const [kind, peak, at] = audio.gains[0]?.gain.events[1] ?? [];
    expect(kind).toBe('ramp');
    expect(peak).toBeCloseTo(0.25);
    expect(at).toBeCloseTo(10.01);
    first?.dispatchEvent(new Event('ended'));
    expect(first?.connections).toEqual([]);
  });

  it('follows the sound switches and the volume', () => {
    const store = usePracticePreferencesStore();
    const sounds = createSounds();
    pointer('pointerdown', 'mouse');
    const played = () => context()!.oscillators.length;

    sounds.key();
    expect(played()).toBe(0); // key sound is off by default
    store.update('sound', { keySound: true });
    sounds.key();
    expect(played()).toBe(1);
    sounds.complete();
    expect(played()).toBe(5);

    store.update('sound', { resultSound: false, completeSound: false });
    sounds.correct();
    sounds.wrong();
    sounds.complete();
    expect(played()).toBe(5);

    store.update('sound', { resultSound: true, volume: 0 });
    sounds.wrong();
    expect(played()).toBe(5);
  });

  it('resumes a suspended context on the next gesture', () => {
    createSounds();
    pointer('pointerdown', 'mouse');
    const audio = context()!;
    audio.state = 'suspended';
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }));
    expect(audio.resumes).toBe(1);
  });

  it('stays silent without Web Audio or when the context cannot be created', () => {
    vi.stubGlobal('AudioContext', undefined);
    const sounds = createSounds();
    pointer('pointerdown', 'mouse');
    expect(() => sounds.correct()).not.toThrow();

    scope?.stop();
    vi.stubGlobal('AudioContext', function Broken() {
      throw new Error('no audio device');
    });
    const broken = createSounds();
    pointer('pointerdown', 'mouse');
    expect(() => broken.complete()).not.toThrow();
  });

  it('stops listening and closes the context when its scope ends', () => {
    createSounds();
    pointer('pointerdown', 'mouse');
    scope?.stop();
    expect(context()?.closed).toBe(true);
    FakeAudioContext.instances = [];
    pointer('pointerdown', 'mouse');
    expect(FakeAudioContext.instances).toHaveLength(0);
  });
});
