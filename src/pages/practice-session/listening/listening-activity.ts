/**
 * The record a listening run leaves in the statistics: one `POST /activity-sessions` when the
 * run reaches its end (`isCompleted: true`) or is left before (`isCompleted: false`), only when
 * at least one sentence was rated, dictated or played to the end. Active time not yet stored
 * is kept for a retry after a failure. A reload or a closed tab stores the unfinished run with a
 * request that outlives the page; a page restored from the back-forward cache starts a new record.
 */
import { onScopeDispose, ref, type Ref, type ShallowRef } from 'vue';
import type { ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import type { StartActivitySessionInput } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { toLocalDate } from 'src/utils/practice-dates';
import { summarizeSentences } from './listening-sentences';
import type { ListeningSessionConfig, SessionSentence } from './listening-types';

type ListeningActivityStatus = 'idle' | 'saving' | 'saved' | 'failed';

/** Members are plain functions: destructuring them is safe. */
export interface ListeningActivity {
  status: Ref<ListeningActivityStatus>;
  markHandled: (sentenceId: number) => void;
  /** Stores the run once; never rejects. `keepalive`: the request outlives the page. */
  store: (completed: boolean, options?: { keepalive?: boolean }) => Promise<void>;
  /** After a stored record: what is handled from now on goes into a new record. */
  reopen: () => void;
}

interface ListeningActivitySource {
  config: ListeningSessionConfig;
  /** Stored title of the material (data, not UI text). */
  title: () => string;
  sentences: ShallowRef<SessionSentence[]>;
  timer: ActiveTimer;
}

export function createListeningActivity(source: ListeningActivitySource): ListeningActivity {
  const { config, sentences, timer } = source;
  const status = ref<ListeningActivityStatus>('idle');
  const handled = new Set<number>();
  /** Active milliseconds taken from the timer but not stored yet. */
  let unsavedMs = 0;
  /** Increased by `reopen`: the answer of an older request no longer changes the status. */
  let record = 0;

  function markHandled(sentenceId: number): void {
    handled.add(sentenceId);
  }

  function buildInput(completed: boolean): StartActivitySessionInput {
    const done = sentences.value.filter((sentence) => handled.has(sentence.id));
    const summary = summarizeSentences(done);
    return {
      kind: 'listening',
      mode: config.mode,
      title: source.title(),
      localDate: toLocalDate(),
      ...(config.materialId === undefined ? {} : { materialId: config.materialId }),
      totalItems: sentences.value.length,
      completedItems: done.length,
      activeMs: unsavedMs,
      isCompleted: completed,
      meta: {
        scope: config.scope,
        understood: summary.understood,
        fuzzy: summary.fuzzy,
        lost: summary.lost,
        dictated: summary.dictated,
        ...(summary.averageAccuracy === undefined
          ? {}
          : { averageAccuracy: summary.averageAccuracy }),
      },
    };
  }

  async function store(completed: boolean, options: { keepalive?: boolean } = {}): Promise<void> {
    const busyOrDone = status.value === 'saving' || status.value === 'saved';
    if (busyOrDone || handled.size === 0) return;
    const own = record;
    unsavedMs += timer.takeDelta();
    status.value = 'saving';
    const input = buildInput(completed);
    try {
      await (options.keepalive
        ? PracticeListeningApi.storeActivityOnUnload(input)
        : PracticeApi.startActivitySession(input));
      if (own !== record) return;
      unsavedMs = 0;
      status.value = 'saved';
    } catch {
      if (own === record) status.value = 'failed';
    }
  }

  function reopen(): void {
    if (status.value !== 'saving' && status.value !== 'saved') return;
    record += 1;
    handled.clear();
    unsavedMs = 0;
    status.value = 'idle';
  }

  return { status, markHandled, store, reopen };
}

/**
 * Stores the unfinished run when the page goes away (reload, closed tab, another site) while the
 * run is still active; `pageshow` from the back-forward cache brings the page back, and the run
 * goes on with a new record. Call it in the run's effect scope.
 */
export function storeOnPageHide(
  activity: ListeningActivity,
  isActive: () => boolean,
  isFinished: () => boolean,
): void {
  const onPageHide = (): void => {
    if (isActive()) void activity.store(isFinished(), { keepalive: true });
  };
  const onPageShow = (event: PageTransitionEvent): void => {
    if (event.persisted) activity.reopen();
  };
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);
  onScopeDispose(() => {
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
  });
}
