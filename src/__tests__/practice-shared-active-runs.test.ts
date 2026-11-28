import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  acquireRun,
  hasRun,
  releaseRun,
  type PracticeRun,
} from 'src/services/practice/shared/active-runs';

interface CounterRun extends PracticeRun {
  count: number;
}

const KEYS = ['words:1', 'words:2', 'listening:45:dictation'];
const makeRun = (dispose: () => void = () => undefined): CounterRun => ({ count: 0, dispose });

afterEach(() => {
  for (const key of KEYS) releaseRun(key);
});

describe('active runs', () => {
  it('creates a run once and hands the same one out again', () => {
    const create = vi.fn(makeRun);

    const first = acquireRun('words:1', create);
    first.count = 3;
    const again = acquireRun('words:1', create);

    expect(again).toBe(first);
    expect(again.count).toBe(3);
    expect(create).toHaveBeenCalledTimes(1);
    expect(hasRun('words:1')).toBe(true);
  });

  it('keeps runs of different keys apart', () => {
    const words = acquireRun('words:1', makeRun);
    const listening = acquireRun('listening:45:dictation', makeRun);

    expect(listening).not.toBe(words);
    expect(hasRun('listening:45:dictation')).toBe(true);
    expect(hasRun('words:2')).toBe(false);
  });

  it('disposes and forgets a released run', () => {
    const dispose = vi.fn();
    acquireRun('words:1', () => makeRun(dispose));

    releaseRun('words:1');

    expect(dispose).toHaveBeenCalledTimes(1);
    expect(hasRun('words:1')).toBe(false);
    releaseRun('words:1');
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('creates a fresh run after a release', () => {
    const firstDispose = vi.fn();
    const secondDispose = vi.fn();
    const first = acquireRun('words:1', () => makeRun(firstDispose));
    releaseRun('words:1');

    const second = acquireRun('words:1', () => makeRun(secondDispose));

    expect(second).not.toBe(first);
    expect(firstDispose).toHaveBeenCalledTimes(1);
    expect(secondDispose).not.toHaveBeenCalled();
  });

  it('does nothing when the key has no run', () => {
    expect(() => {
      releaseRun('words:2');
    }).not.toThrow();
    expect(hasRun('words:2')).toBe(false);
  });

  it('forgets a run even when its dispose throws', () => {
    acquireRun('words:1', () =>
      makeRun(() => {
        throw new Error('dispose failed');
      }),
    );

    expect(() => {
      releaseRun('words:1');
    }).toThrow('dispose failed');
    expect(hasRun('words:1')).toBe(false);
  });

  it('disposes once when dispose releases the same key again', () => {
    const dispose = vi.fn(() => {
      releaseRun('words:1');
    });
    acquireRun('words:1', () => makeRun(dispose));

    releaseRun('words:1');

    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('does not register a run whose creation fails', () => {
    expect(() =>
      acquireRun('words:2', (): PracticeRun => {
        throw new Error('cannot start');
      }),
    ).toThrow('cannot start');
    expect(hasRun('words:2')).toBe(false);
  });
});
