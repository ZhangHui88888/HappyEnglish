/**
 * Registry of running practice sessions. MainLayout re-creates the route component when the
 * window crosses a layout breakpoint, so a run (its reactive state, timers, outbox) lives here
 * and not in a component: a view acquires its run on mount and releases it when the session is
 * completed or left. Keys are kind + id, for example `words:123` or `listening:45:dictation`.
 */

export interface PracticeRun {
  /** Stops everything the run owns (effect scope, timers, audio). Called once by `releaseRun`. */
  dispose(): void;
}

const runs = new Map<string, PracticeRun>();

/**
 * The run registered under `key`, created with `create` when there is none. The caller decides
 * the run type of a key; every caller of one key must ask for the same type.
 */
export function acquireRun<T extends PracticeRun>(key: string, create: () => T): T {
  const existing = runs.get(key);
  if (existing) return existing as T;
  const run = create();
  runs.set(key, run);
  return run;
}

/** Removes the run of `key` and disposes it; does nothing when there is none. */
export function releaseRun(key: string): void {
  const run = runs.get(key);
  if (!run) return;
  // Unregister first: a `dispose` that throws or releases again must not leave a dead run behind.
  runs.delete(key);
  run.dispose();
}

export function hasRun(key: string): boolean {
  return runs.has(key);
}
