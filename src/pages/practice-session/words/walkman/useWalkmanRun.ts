/**
 * The walkman run for the calling view. Acquired on setup; a remount of the view at the same
 * route (MainLayout re-creates route components across layout breakpoints) finds the same run.
 * Unmounting patches progress; the run is released on exit or when the route no longer shows
 * this session (the learner navigated away), never on a mere remount.
 */
import { onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import type { WordSessionState } from 'src/models/practice';
import { acquireRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { createWalkmanRun, type WalkmanRun } from './walkman-run';

export function useWalkmanRun(
  state: WordSessionState,
  onExit: () => void,
): { run: WalkmanRun; exit: () => void } {
  const key = `walkman:${state.session.id}`;
  const run = acquireRun(key, () => createWalkmanRun(state));
  const route = useRoute();
  const sessionPath = route.fullPath;
  let released = false;

  function release(): void {
    released = true;
    run.saveProgress();
    releaseRun(key);
  }

  onBeforeUnmount(() => {
    if (released) return;
    if (route.fullPath === sessionPath) run.saveProgress();
    else release();
  });

  return {
    run,
    exit: () => {
      release();
      onExit();
    },
  };
}
