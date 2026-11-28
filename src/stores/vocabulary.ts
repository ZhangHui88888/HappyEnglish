import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { ChapterVocabularyMarker } from 'src/models/learning';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { readLocalJson, writeLocalJson } from 'src/utils/local-preferences';

const STORAGE_KEY = 'happyenglish-vocabulary-preferences';
/** Set once the mastery kept in this browser has been uploaded to the local server. */
const UPLOADED_KEY = 'happyenglish-vocabulary-mastery-uploaded-v1';
const STORAGE_ERROR = '保存失败：浏览器存储不可用，本次修改仅在当前页面有效。';

/** A mastery change the local server has not confirmed yet. */
interface PendingMastery {
  entryId: number;
  mastered: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isEntryId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const isPendingMastery = (value: unknown): value is PendingMastery =>
  isRecord(value) && isEntryId(value.entryId) && typeof value.mastered === 'boolean';

/** `list` with `change` as the newest change of its entry. */
const withChange = (list: PendingMastery[], change: PendingMastery): PendingMastery[] => [
  ...list.filter((item) => item.entryId !== change.entryId),
  { entryId: change.entryId, mastered: change.mastered },
];
const withoutChange = (list: PendingMastery[], change: PendingMastery): PendingMastery[] =>
  list.filter((item) => item.entryId !== change.entryId || item.mastered !== change.mastered);

/** The saved preferences; anything unreadable falls back to the defaults. */
function loadSaved() {
  const stored = readLocalJson(STORAGE_KEY);
  const saved = isRecord(stored) ? stored : {};
  const pending = Array.isArray(saved.pendingMastery) ? saved.pendingMastery : [];
  return {
    ieltsEnabled: saved.ieltsEnabled !== false,
    masteredIds: Array.isArray(saved.masteredIds) ? saved.masteredIds.filter(isEntryId) : [],
    pendingMastery: pending.filter(isPendingMastery).reduce<PendingMastery[]>(withChange, []),
  };
}

/** The server's mastered ids with the changes it has not confirmed yet applied on top. */
function mergeMastered(serverIds: readonly unknown[], pending: PendingMastery[]): number[] {
  const merged = new Set(serverIds.filter(isEntryId));
  for (const change of pending) {
    if (change.mastered) merged.add(change.entryId);
    else merged.delete(change.entryId);
  }
  return [...merged];
}

/** Only a missing answer or a server error may succeed later; any other refusal is final. */
const isRetryable = (error: unknown): boolean =>
  !(error instanceof ApiError) || error.status === 0 || error.status >= 500;

/**
 * Reading-vocabulary mastery: a synchronous facade over the local server. Mastery is read and
 * changed synchronously from the copy kept in this browser; `hydrate()` (called once by the app
 * shell) uploads that copy on the first run, then replaces it with the server's list. After a
 * successful hydrate every change is also sent to the server; changes the server has not
 * confirmed stay in a pending list kept in this browser and are sent again by the next hydrate.
 */
export const useVocabularyStore = defineStore('vocabulary', () => {
  const saved = loadSaved();
  const ieltsEnabled = ref(saved.ieltsEnabled);
  const masteredIds = ref<number[]>(saved.masteredIds);
  const pendingMastery = ref<PendingMastery[]>(saved.pendingMastery);
  const storageError = ref('');
  /** Shared by every caller: the store exists once per app, so mastery is synchronised once. */
  let hydration: Promise<void> | undefined;
  let synced = false;
  /** Changes are sent one after another so the server applies them in the order they were made. */
  let queue: Promise<void> = Promise.resolve();

  const mastered = computed(() => new Set(masteredIds.value));
  const isMastered = (id: number) => mastered.value.has(id);

  /** True while a mastery change of the entry waits for the local server's confirmation. */
  const isMasteryPending = (id: number) => pendingMastery.value.some((item) => item.entryId === id);
  const isPending = (change: PendingMastery) =>
    pendingMastery.value.some(
      (item) => item.entryId === change.entryId && item.mastered === change.mastered,
    );
  /** Sends a change unless a newer one replaced it; rejects when it should be sent again later. */
  const sendChange = async (change: PendingMastery) => {
    if (!isPending(change)) return;
    try {
      await PracticeApi.setMastery({ entryId: change.entryId, mastered: change.mastered });
    } catch (error) {
      if (isRetryable(error)) throw error;
      console.warn('本机服务器拒绝了这条掌握状态修改，不再重试', change, error);
    }
    pendingMastery.value = withoutChange(pendingMastery.value, change);
  };
  const enqueue = (change: PendingMastery): Promise<void> => {
    const sent = queue.then(() => sendChange(change));
    queue = sent.catch(() => undefined);
    return sent;
  };

  const setMastered = (id: number, value: boolean) => {
    const next = new Set(masteredIds.value);
    if (value) next.add(id);
    else next.delete(id);
    masteredIds.value = [...next];
    const change = { entryId: id, mastered: value };
    pendingMastery.value = withChange(pendingMastery.value, change);
    if (!synced) return;
    enqueue(change).catch((error: unknown) => {
      console.warn('掌握状态未能同步到本机服务器，下次启动时重试', error);
    });
  };

  /**
   * Mirrors mastery the server has already applied (a whole chapter marked known, a word un-marked
   * from a list, a word marked known in a session): updates the local copy and drops the pending
   * changes of those words, so an older queued change cannot undo it. Sends nothing.
   */
  const applyServerMastery = (entryIds: readonly number[], value: boolean) => {
    if (entryIds.length === 0) return;
    const ids = new Set(entryIds);
    const next = new Set(masteredIds.value);
    for (const id of ids) {
      if (value) next.add(id);
      else next.delete(id);
    }
    masteredIds.value = [...next];
    pendingMastery.value = pendingMastery.value.filter((item) => !ids.has(item.entryId));
  };

  const uploadLocalIds = async () => {
    if (readLocalJson(UPLOADED_KEY) !== null) return;
    const ids = masteredIds.value;
    const size = PRACTICE_LIMITS.masteredImportIds;
    for (let start = 0; start < ids.length; start += size) {
      await PracticeApi.importMasteredEntryIds(ids.slice(start, start + size));
    }
    writeLocalJson(UPLOADED_KEY, true);
  };
  const synchronize = async () => {
    await uploadLocalIds();
    const { entryIds } = await PracticeApi.getMasteredEntryIds();
    masteredIds.value = mergeMastered(entryIds, pendingMastery.value);
    synced = true;
    for (const change of pendingMastery.value) await enqueue(change);
  };
  /** Synchronises mastery with the local server once; never rejects (failures are logged). */
  const hydrate = (): Promise<void> => {
    hydration ??= synchronize().catch((error: unknown) => {
      console.warn('掌握状态未能与本机服务器同步，暂用浏览器中保存的记录', error);
    });
    return hydration;
  };

  const highlightForms = (words: ChapterVocabularyMarker[]) => {
    if (!ieltsEnabled.value) return new Set<string>();
    const excluded = new Set(
      words
        .filter((word) => isMastered(word.entryId))
        .flatMap((word) => [word.headword, ...word.forms])
        .map((form) => form.toLowerCase()),
    );
    return new Set(
      words
        .filter((word) => word.isIelts && !isMastered(word.entryId))
        .flatMap((word) => [word.headword, ...word.forms])
        .map((form) => form.toLowerCase())
        .filter((form) => !excluded.has(form)),
    );
  };
  watch(
    [ieltsEnabled, masteredIds, pendingMastery],
    () => {
      const written = writeLocalJson(STORAGE_KEY, {
        ieltsEnabled: ieltsEnabled.value,
        masteredIds: masteredIds.value,
        pendingMastery: pendingMastery.value,
      });
      storageError.value = written ? '' : STORAGE_ERROR;
    },
    { flush: 'sync' },
  );
  return {
    ieltsEnabled,
    storageError,
    isMastered,
    isMasteryPending,
    setMastered,
    applyServerMastery,
    highlightForms,
    hydrate,
  };
});
