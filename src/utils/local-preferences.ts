/**
 * JSON values in `localStorage` for per-browser preferences. Storage can be missing, blocked
 * or full: reading then gives `null` and writing reports `false`, nothing ever throws.
 */

/** The parsed value stored under `key`; `null` when missing, not JSON, or storage is unavailable. */
export function readLocalJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    // Unreadable storage or a damaged value behaves like "nothing saved".
    return null;
  }
}

/** Stores `value` as JSON (`undefined` removes the key). `false` when it could not be saved. */
export function writeLocalJson(key: string, value: unknown): boolean {
  try {
    const serialized = JSON.stringify(value) as string | undefined;
    if (serialized === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, serialized);
    return true;
  } catch {
    // Quota exceeded, blocked storage or a value that cannot be serialised.
    return false;
  }
}
