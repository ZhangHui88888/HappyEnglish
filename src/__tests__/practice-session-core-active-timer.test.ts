import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import { useActiveTimer, type ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';

let scope: EffectScope | undefined;

function createTimer(): ActiveTimer {
  scope = effectScope(true);
  const timer = scope.run(() => useActiveTimer());
  if (!timer) throw new Error('timer not created');
  return timer;
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-28T09:00:00'));
});

afterEach(() => {
  scope?.stop();
  scope = undefined;
  Reflect.deleteProperty(document, 'visibilityState');
  vi.useRealTimers();
});

describe('useActiveTimer', () => {
  it('counts while the page is visible and the last input is less than a minute old', () => {
    const timer = createTimer();
    vi.advanceTimersByTime(30_000);
    expect(timer.takeDelta()).toBe(30_000);
    vi.advanceTimersByTime(45_000);
    // The input window of the opening ended 60 s after it.
    expect(timer.takeDelta()).toBe(30_000);
    expect(timer.takeDelta()).toBe(0);
  });

  it('starts counting again with new input', () => {
    const timer = createTimer();
    vi.advanceTimersByTime(90_000);
    timer.markActive();
    vi.advanceTimersByTime(10_000);
    expect(timer.takeDelta()).toBe(70_000);
    expect(timer.totalMs.value).toBe(70_000);
  });

  it('stops while the page is hidden', () => {
    const timer = createTimer();
    vi.advanceTimersByTime(5_000);
    setVisibility('hidden');
    vi.advanceTimersByTime(20_000);
    timer.markActive();
    vi.advanceTimersByTime(20_000);
    setVisibility('visible');
    vi.advanceTimersByTime(5_000);
    expect(timer.takeDelta()).toBe(10_000);
  });

  it('counts while audio plays, hidden page and no input included', () => {
    const timer = createTimer();
    setVisibility('hidden');
    timer.setPlaying(true);
    vi.advanceTimersByTime(180_000);
    timer.setPlaying(false);
    vi.advanceTimersByTime(10_000);
    expect(timer.takeDelta()).toBe(180_000);
  });

  it('keeps a running total that follows the clock every second', () => {
    const timer = createTimer();
    vi.advanceTimersByTime(3_000);
    expect(timer.totalMs.value).toBe(3_000);
    timer.takeDelta();
    vi.advanceTimersByTime(2_000);
    expect(timer.totalMs.value).toBe(5_000);
  });

  it('does not count a suspended machine while audio plays (R-words-2)', () => {
    const timer = createTimer();
    timer.setPlaying(true);
    vi.advanceTimersByTime(5_000);
    expect(timer.takeDelta()).toBe(5_000);

    // Both clocks jump at once and no tick ran in between (the event loop was frozen).
    vi.setSystemTime(Date.now() + 8 * 3_600_000);
    const loopClock = vi.spyOn(performance, 'now');
    loopClock.mockReturnValue(performance.now() + 8 * 3_600_000);
    expect(timer.takeDelta()).toBe(0);
    loopClock.mockRestore();
  });

  it('does not count a wall-clock jump the event loop never saw (sleep with a paused clock)', () => {
    const timer = createTimer();
    timer.setPlaying(true);
    const loopTime = performance.now();
    const loopClock = vi.spyOn(performance, 'now').mockReturnValue(loopTime);
    vi.setSystemTime(Date.now() + 8 * 3_600_000);
    expect(timer.takeDelta()).toBe(0);
    // Playing on afterwards counts again.
    loopClock.mockReturnValue(loopTime + 2_000);
    vi.setSystemTime(Date.now() + 2_000);
    expect(timer.takeDelta()).toBe(2_000);
    loopClock.mockRestore();
  });

  it('keeps counting a hidden page while its audio plays, tick after tick', () => {
    const timer = createTimer();
    setVisibility('hidden');
    timer.setPlaying(true);
    vi.advanceTimersByTime(600_000);
    expect(timer.takeDelta()).toBe(600_000);
  });

  it('stops ticking and listening when its scope ends', () => {
    const timer = createTimer();
    vi.advanceTimersByTime(2_000);
    scope?.stop();
    vi.advanceTimersByTime(5_000);
    expect(timer.totalMs.value).toBe(2_000);
    expect(vi.getTimerCount()).toBe(0);
  });
});
