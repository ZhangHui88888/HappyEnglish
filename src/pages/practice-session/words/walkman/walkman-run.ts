/**
 * The walkman run of one word session (SPEC rule 18): position, loop state, favourites and the
 * session reporting live here, in a detached effect scope kept by the run registry, so a
 * remount of the view (a layout switch) changes nothing and the audio keeps playing. Walkman
 * posts no attempts: only progress (`completedItems` = words passed) and active time.
 */
import { effectScope, onScopeDispose, ref, watch, type Ref } from 'vue';
import { useActiveTimer, type ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import {
  useSessionReporter,
  type SessionReporter,
} from 'src/composables/practice/sessions/useSessionReporter';
import { useSoundEffects } from 'src/composables/practice/sessions/useSoundEffects';
import { useSpeechPlayer } from 'src/composables/practice/sessions/useSpeechPlayer';
import type { PracticeWord, WordSessionState } from 'src/models/practice';
import { practiceSpeechUrl } from 'src/services/practice-api';
import type { PracticeRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { createWalkmanFavorites } from './walkman-favorites';
import { createWalkmanPlayback, type WalkmanStatus } from './walkman-playback';
import { isSpeechServiceDown } from 'src/services/practice/shared/speech-health';

/** Progress and active time are patched at least this often while the run lives. */
const PATCH_INTERVAL_MS = 30_000;

export interface WalkmanRun extends PracticeRun {
  words: readonly PracticeWord[];
  index: Ref<number>;
  status: Ref<WalkmanStatus>;
  errorCode: Ref<string>;
  /** `GET /api/tts/health` answered "not ok" when the run started. */
  ttsDown: Ref<boolean>;
  immersive: Ref<boolean>;
  settingsOpen: Ref<boolean>;
  favoriteSaving: Ref<boolean>;
  favoriteError: Ref<unknown>;
  isFavorite: (word: PracticeWord) => boolean;
  previous: () => void;
  next: () => void;
  togglePause: () => void;
  restart: () => void;
  toggleFavorite: () => void;
  /** Patches progress and active time now (skipped when nothing changed). */
  saveProgress: () => void;
}

interface WalkmanProgress {
  resumeIndex: number;
  pass: (count: number) => void;
  complete: () => void;
  save: () => void;
}

/** Words passed so far; a reopened session resumes after the words it already passed. */
function createProgress(
  state: WordSessionState,
  reporter: SessionReporter,
  timer: ActiveTimer,
): WalkmanProgress {
  const total = state.words.length;
  let completed = state.session.isCompleted;
  let passed = completed ? total : Math.min(Math.max(state.session.completedItems, 0), total);
  let reported = passed;

  function save(isCompleted = false): void {
    const activeMsDelta = timer.takeDelta();
    if (!isCompleted && passed === reported && activeMsDelta === 0) return;
    reported = passed;
    void reporter.patch({
      activeMsDelta,
      totalItems: total,
      completedItems: passed,
      ...(isCompleted ? { isCompleted: true } : {}),
    });
  }

  return {
    resumeIndex: passed < total ? passed : 0,
    pass: (count) => {
      passed = Math.max(passed, Math.min(count, total));
    },
    complete: () => {
      passed = total;
      if (completed) return;
      completed = true;
      save(true);
    },
    save: () => save(),
  };
}

/** The page is going away (reload, closed tab): the progress goes out with `keepalive`. */
function saveOnPageHide(progress: WalkmanProgress, reporter: SessionReporter): void {
  const onPageHide = (): void => {
    progress.save();
    reporter.sendOnExit();
  };
  window.addEventListener('pagehide', onPageHide);
  onScopeDispose(() => window.removeEventListener('pagehide', onPageHide));
}

function setupRun(state: WordSessionState): Omit<WalkmanRun, 'dispose'> {
  const store = usePracticePreferencesStore();
  const reader = useReaderStore();
  const player = useSpeechPlayer();
  const timer = useActiveTimer();
  const sounds = useSoundEffects();
  const favorites = createWalkmanFavorites();
  const reporter = useSessionReporter(state.session.id);
  const progress = createProgress(state, reporter, timer);
  saveOnPageHide(progress, reporter);
  const words = state.words;
  const ttsDown = ref(false);

  const playback = createWalkmanPlayback({
    words,
    player,
    urlOf: (word) => practiceSpeechUrl(word.headword, reader.wordPronunciation),
    settings: () => {
      const { answer, walkman } = store.preferences;
      const loop = walkman.loop;
      return {
        rate: answer.playRate,
        times: answer.playCount,
        gapMs: walkman.gapSeconds * 1000,
        loop,
      };
    },
    startIndex: progress.resumeIndex,
    onPassed: progress.pass,
    onEnd: () => {
      progress.complete();
      if (!store.preferences.walkman.loop) sounds.complete();
    },
  });

  watch(
    playback.status,
    (status) => timer.setPlaying(status === 'playing' || status === 'waiting'),
    { immediate: true },
  );
  watch(playback.index, () => {
    favorites.error.value = null;
  });
  void isSpeechServiceDown().then((down) => {
    ttsDown.value = down;
  });
  const patchTimer = setInterval(progress.save, PATCH_INTERVAL_MS);
  onScopeDispose(() => {
    clearInterval(patchTimer);
    playback.stop();
  });

  /** A learner command also counts as input for the active time. */
  const command = (action: () => void) => (): void => {
    timer.markActive();
    action();
  };
  const toggleFavorite = (): void => {
    const word = words[playback.index.value];
    if (word) void favorites.toggle(word, store.preferences.review.addFavoritesToReview);
  };

  playback.start();
  return {
    words,
    index: playback.index,
    status: playback.status,
    errorCode: playback.errorCode,
    ttsDown,
    immersive: ref(false),
    settingsOpen: ref(false),
    favoriteSaving: favorites.saving,
    favoriteError: favorites.error,
    isFavorite: favorites.isSaved,
    previous: command(playback.previous),
    next: command(playback.next),
    togglePause: command(playback.togglePause),
    restart: command(playback.restart),
    toggleFavorite: command(toggleFavorite),
    saveProgress: progress.save,
  };
}

/** Creates the run of `state` with its own effect scope; the run starts playing at once. */
export function createWalkmanRun(state: WordSessionState): WalkmanRun {
  const scope = effectScope(true);
  const run = scope.run(() => setupRun(state))!;
  return { ...run, dispose: () => scope.stop() };
}
