/**
 * Moving through the sentences of a listening run, and noticing when the learner navigated away
 * from the run's URL without leaving it (sidebar, browser Back).
 */
import { onScopeDispose } from 'vue';
import type { Router } from 'vue-router';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import type { ListeningAnswers } from './listening-answers';
import type { ListeningAudio } from './listening-audio';
import type { ListeningCore } from './listening-types';

/** Members are plain functions: destructuring them is safe. */
export interface ListeningNavigation {
  /** Moves to a sentence: answer forgotten, audio played when auto-play is on. */
  goTo: (index: number) => void;
  /** The next sentence, or the end of the run (report) after the last one. */
  next: () => void;
  previous: () => void;
  /** Answer the current sentence again. */
  retryCurrent: () => void;
}

/**
 * Leaves the run when the router moves to another URL than the run's. A layout switch (rule 18)
 * re-creates the view without navigating, so the run survives it however long the new view takes
 * to appear. Call it in the run's effect scope; the hook goes with the scope.
 */
export function createRouteWatch(leave: () => void): (router: Router, path: string) => void {
  let remove: (() => void) | undefined;
  onScopeDispose(() => remove?.());
  return (router, path) => {
    remove?.();
    remove = router.afterEach((to, _from, failure) => {
      if (!failure && to.fullPath !== path) leave();
    });
  };
}

interface NavigationParts {
  answers: ListeningAnswers;
  audio: ListeningAudio;
  /** Loads the names of the current sentence's material when the run needs them. */
  ensureNames: () => void;
  /** Called by `next` after the last sentence. */
  finish: () => void;
}

export function createNavigation(core: ListeningCore, parts: NavigationParts): ListeningNavigation {
  const store = usePracticePreferencesStore();
  const { sentences, cursor } = core;

  function goTo(index: number): void {
    if (index < 0 || index >= sentences.value.length) return;
    cursor.value = index;
    core.phase.value = 'answering';
    parts.answers.reset();
    parts.audio.stop();
    parts.ensureNames();
    if (store.preferences.listening.autoPlay) void parts.audio.play();
    parts.audio.prefetchAfter(index);
  }

  return {
    goTo,
    next: () => {
      if (cursor.value >= sentences.value.length - 1) parts.finish();
      else goTo(cursor.value + 1);
    },
    previous: () => goTo(cursor.value - 1),
    retryCurrent: () => goTo(cursor.value),
  };
}
