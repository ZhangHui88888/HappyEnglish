/**
 * Values of single vocabulary tests kept in this browser's localStorage: one JSON object per
 * storage key with an entry per test id, and only the newest tests (highest ids) are kept.
 */
import { readLocalJson, writeLocalJson } from 'src/utils/local-preferences';

/** Tests whose values are kept per storage key; the oldest are dropped first. */
const KEPT_TESTS = 5;
const TEST_ID_KEY = /^\d+$/;

export interface TestStorage {
  /** The stored value of a test; `undefined` when there is none. */
  read: (testId: number) => unknown;
  write: (testId: number, value: unknown) => void;
  forget: (testId: number) => void;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The per-test values stored under `storageKey`. */
export function testStorage(storageKey: string): TestStorage {
  const entries = (): Record<string, unknown> => {
    const stored = readLocalJson(storageKey);
    return isRecord(stored) ? stored : {};
  };

  const write = (testId: number, value: unknown): void => {
    const tests = { ...entries(), [String(testId)]: value };
    const kept = Object.keys(tests)
      .filter((key) => TEST_ID_KEY.test(key))
      .sort((left, right) => Number(right) - Number(left))
      .slice(0, KEPT_TESTS);
    writeLocalJson(storageKey, Object.fromEntries(kept.map((key) => [key, tests[key]])));
  };

  const forget = (testId: number): void => {
    const others = Object.entries(entries()).filter(([key]) => key !== String(testId));
    writeLocalJson(storageKey, Object.fromEntries(others));
  };

  return { read: (testId) => entries()[String(testId)], write, forget };
}
