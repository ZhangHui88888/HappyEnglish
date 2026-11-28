/**
 * The run of one word session (SPEC §7, rule 18): what must survive the session view being
 * re-created by a layout switch lives here, registered under `words:<id>`. The load and the
 * running session own a detached effect scope; releasing the run stops it.
 */
import { effectScope, ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import type { WordSessionState } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { sendStoredAttempts } from 'src/services/practice/sessions/session-outbox-store';
import { acquireRun, type PracticeRun } from 'src/services/practice/shared/active-runs';
import { createWordSessionController, type WordSessionController } from './word-session-controller';

export interface WordSessionRun extends PracticeRun {
  readonly key: string;
  /** The session as the server rebuilds it (`GET /sessions/:id`). */
  readonly resource: AsyncResource<WordSessionState>;
  /** The running session; `null` while loading, after a failure and for walkman sessions. */
  readonly controller: ShallowRef<WordSessionController | null>;
  /** The immersive shell is on (kept across layout switches like the rest of the run). */
  readonly immersive: Ref<boolean>;
}

const wordRunKey = (sessionId: number): string => `words:${sessionId}`;

function createWordRun(sessionId: number): WordSessionRun {
  const scope = effectScope(true);
  const controller = shallowRef<WordSessionController | null>(null);

  async function load(): Promise<WordSessionState> {
    // Answers an earlier visit could not save go first, so the session resumes after them.
    await sendStoredAttempts(sessionId);
    const state = await PracticeApi.getSession(sessionId);
    // The walkman view runs its own session; a run released while loading starts nothing.
    if (state.session.mode !== 'walkman' && !controller.value && scope.active) {
      controller.value = scope.run(() => createWordSessionController(state)) ?? null;
    }
    return state;
  }

  return {
    key: wordRunKey(sessionId),
    resource: useAsyncResource(load),
    controller,
    immersive: ref(false),
    dispose: () => scope.stop(),
  };
}

/** The run of the session, created (and loading) when there is none yet. */
export function acquireWordRun(sessionId: number): WordSessionRun {
  return acquireRun(wordRunKey(sessionId), () => createWordRun(sessionId));
}
