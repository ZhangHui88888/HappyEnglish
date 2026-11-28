/**
 * The session view's side of its run: acquires `words:<id>` when the view is created, saves the
 * progress when the view goes away, and releases the run once the session is left (exit, or the
 * route moving on to anything else). A view re-created by a layout switch finds the run intact.
 */
import { computed, onBeforeUnmount, type ComputedRef, type WritableComputedRef } from 'vue';
import { useRoute } from 'vue-router';
import type { PracticeView } from 'src/constants/practice';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { PracticeSessionKind, WordSessionState } from 'src/models/practice';
import { ApiError } from 'src/services/api-client';
import { releaseRun } from 'src/services/practice/shared/active-runs';
import type { WordSessionController } from './word-session-controller';
import { acquireWordRun } from './word-session-run';

export interface WordSessionView {
  resource: AsyncResource<WordSessionState>;
  controller: ComputedRef<WordSessionController | null>;
  isWalkman: ComputedRef<boolean>;
  immersive: WritableComputedRef<boolean>;
  /** Saves, releases the run and goes back (or to the list the session came from). */
  exit: () => void;
}

const SESSION_ID = /^[1-9]\d{0,14}$/;

/** Where "exit" leads when there is no history entry to go back to. */
const EXIT_VIEWS: Partial<Record<PracticeSessionKind, PracticeView | 'hub'>> = {
  chapter: 'books',
  errors: 'mistakes',
  favorites: 'favorites',
};

/** The id in `?session=`, when it is a positive whole number. */
function parseSessionId(raw: unknown): number | undefined {
  return typeof raw === 'string' && SESSION_ID.test(raw) ? Number(raw) : undefined;
}

/** A missing or malformed id reads like an unknown session. */
const missingSession = (): Promise<never> =>
  Promise.reject(new ApiError('', 404, 'session_not_found'));

export function useWordSessionRun(): WordSessionView {
  const route = useRoute();
  const navigation = usePracticeNavigation();
  const path = route.path;
  const sessionId = parseSessionId(route.query.session);
  const run = sessionId === undefined ? undefined : acquireWordRun(sessionId);
  const resource = run?.resource ?? useAsyncResource(missingSession);
  let left = false;

  function leave(): void {
    if (!run || left) return;
    left = true;
    run.controller.value?.core.saveProgress();
    releaseRun(run.key);
  }

  const stillOpen = (): boolean =>
    route.path === path && parseSessionId(route.query.session) === sessionId;

  onBeforeUnmount(() => {
    if (stillOpen()) run?.controller.value?.core.saveProgress();
    else leave();
  });

  return {
    resource,
    controller: computed(() => run?.controller.value ?? null),
    isWalkman: computed(() => resource.data.value?.session.mode === 'walkman'),
    immersive: computed({
      get: () => run?.immersive.value ?? false,
      set: (value) => {
        if (run) run.immersive.value = value;
      },
    }),
    exit: () => {
      const kind = resource.data.value?.session.kind;
      leave();
      navigation.exitSession((kind && EXIT_VIEWS[kind]) ?? 'hub');
    },
  };
}
