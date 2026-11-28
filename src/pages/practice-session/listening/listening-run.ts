/**
 * The run of one listening session (SPEC §7 rule 18): loaded sentences, cursor, revealed state,
 * answers, audio, playback and active time live in a detached effect scope registered as
 * `listening:<material | errors>:<mode>`, so the view can be re-created (window resize) without
 * losing anything. A run is left — stored as an activity session and released — on an explicit
 * exit, or when the app navigates away from the run's URL. Leaving stops its audio for good.
 * When the page itself goes away (reload, closed tab) the unfinished run is stored with a request
 * that outlives the page.
 */
import {
  computed,
  effectScope,
  onScopeDispose,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
} from 'vue';
import type { Router } from 'vue-router';
import { useActiveTimer, type ActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { acquireRun, releaseRun, type PracticeRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import {
  createListeningActivity,
  storeOnPageHide,
  type ListeningActivity,
} from './listening-activity';
import { createListeningAnswers, type ListeningAnswers } from './listening-answers';
import { createListeningAudio, type ListeningAudio } from './listening-audio';
import { createMaterialNamesCache, loadSessionData } from './listening-data';
import {
  createNavigation,
  createRouteWatch,
  type ListeningNavigation,
} from './listening-navigation';
import { createListeningPlayback, type ListeningPlayback } from './listening-playback';
import { listeningRunKey, sameListeningConfig } from './listening-session-config';
import { scopeSentences, startIndex } from './listening-sentences';
import type {
  ListeningCore,
  ListeningPhase,
  ListeningSessionConfig,
  ListeningSessionData,
  SessionSentence,
} from './listening-types';

type ListeningScreen = 'stage' | 'report';

export interface ListeningRun extends PracticeRun, ListeningNavigation {
  core: ListeningCore;
  resource: AsyncResource<ListeningSessionData>;
  screen: Ref<ListeningScreen>;
  /** The run went past its last sentence. */
  finished: Ref<boolean>;
  /** Names of the current sentence's material (lower-cased). */
  names: ComputedRef<readonly string[]>;
  timer: ActiveTimer;
  audio: ListeningAudio;
  answers: ListeningAnswers;
  playback: ListeningPlayback;
  activity: ListeningActivity;
  openReport: () => void;
  closeReport: () => void;
  /** Stores the run (completed when it reached its end) and releases it. Only the first call counts. */
  leave: () => void;
  /** Leaves the run once `router` navigates to another URL than `path` (the run's view URL). */
  watchRoute: (router: Router, path: string) => void;
}

function buildRun(key: string, config: ListeningSessionConfig): Omit<ListeningRun, 'dispose'> {
  const store = usePracticePreferencesStore();
  const sentences = shallowRef<SessionSentence[]>([]);
  const cursor = ref(0);
  const screen = ref<ListeningScreen>('stage');
  const finished = ref(false);
  const title = ref('');
  const timer = useActiveTimer();
  const namesCache = createMaterialNamesCache();
  const activity = createListeningActivity({ config, title: () => title.value, sentences, timer });
  const core: ListeningCore = {
    config,
    sentences,
    cursor,
    phase: ref<ListeningPhase>('answering'),
    current: computed(() => sentences.value[cursor.value]),
    replaceSentence: (sentence) => {
      sentences.value = sentences.value.map((item) =>
        item.id === sentence.id ? { ...item, ...sentence } : item,
      );
    },
    markHandled: activity.markHandled,
  };
  const audio = createListeningAudio(core, timer);
  const answers = createListeningAnswers(core);
  const playback = createListeningPlayback(core, audio, finish);
  const ensureNames = (): void => {
    const materialId = core.current.value?.materialId;
    if (config.materialId === undefined && materialId !== undefined) namesCache.ensure(materialId);
  };
  const navigation = createNavigation(core, { answers, audio, ensureNames, finish });
  let left = false;
  // A run disposed by the registry can no longer be left (its key may belong to a newer run).
  onScopeDispose(() => {
    left = true;
  });

  function finish(): void {
    if (left) return;
    playback.pause();
    finished.value = true;
    screen.value = 'report';
    void activity.store(true);
  }

  function leave(): void {
    if (left) return;
    left = true;
    void activity.store(finished.value);
    releaseRun(key);
  }

  function begin(data: ListeningSessionData): void {
    title.value = data.title;
    sentences.value = scopeSentences(data.sentences, config.scope);
    const index = startIndex(sentences.value, config.mode, config.scope, config.from);
    if (config.mode !== 'playback') {
      navigation.goTo(index);
      return;
    }
    cursor.value = index;
    if (store.preferences.listening.autoPlay && sentences.value.length > 0) playback.start();
  }

  const resource = useAsyncResource(async () => {
    const data = await loadSessionData(config);
    // A run left while it loaded must not start playing.
    if (!left) begin(data);
    return data;
  });
  storeOnPageHide(
    activity,
    () => !left,
    () => finished.value,
  );

  const names = computed<readonly string[]>(() => {
    if (config.materialId !== undefined) return resource.data.value?.names ?? [];
    const materialId = core.current.value?.materialId;
    return materialId === undefined ? [] : (namesCache.names.value.get(materialId) ?? []);
  });

  return {
    core,
    resource,
    screen,
    finished,
    names,
    timer,
    audio,
    answers,
    playback,
    activity,
    ...navigation,
    watchRoute: createRouteWatch(leave),
    openReport: () => {
      playback.pause();
      screen.value = 'report';
    },
    closeReport: () => {
      screen.value = 'stage';
    },
    leave,
  };
}

function createListeningRun(key: string, config: ListeningSessionConfig): ListeningRun {
  const scope = effectScope(true);
  const parts = scope.run(() => buildRun(key, config));
  if (!parts) throw new Error('The effect scope of a new listening run is inactive.');
  return { ...parts, dispose: () => scope.stop() };
}

/**
 * The run of the session `config` asks for: the registered one when it was created for the same
 * session (a remount), otherwise a new one (an older run of the key is left first).
 */
export function acquireListeningRun(config: ListeningSessionConfig): ListeningRun {
  const key = listeningRunKey(config);
  const run = acquireRun(key, () => createListeningRun(key, config));
  if (sameListeningConfig(run.core.config, config)) return run;
  run.leave();
  return acquireRun(key, () => createListeningRun(key, config));
}
