/**
 * What the listening session view needs around its run: the run of the URL's session, the
 * shell's title and progress, the async state, and the ways out. Every way out leaves the run
 * (stores and releases it), and so does navigating to another URL; a view re-created on the same
 * URL (window resize) keeps it.
 */
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
  type ShallowRef,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { ListeningMode } from 'src/models/practice-listening';
import { ApiError } from 'src/services/api-client';
import { acquireListeningRun, type ListeningRun } from './listening-run';
import { parseListeningQuery } from './listening-session-config';
import type { ListeningSessionConfig } from './listening-types';

interface ShellState {
  /** The material (or "Sentence mistakes"). */
  title: ComputedRef<string>;
  /** "mode [· review]": kept visible when a narrow screen cuts the title. */
  titleDetail: ComputedRef<string>;
  progress: ComputedRef<number>;
  progressLabel: ComputedRef<string>;
}

interface ListeningSessionView extends ShellState {
  run: ShallowRef<ListeningRun | undefined>;
  /** Changes when the run is replaced in place ("practise these again" on the same URL). */
  runKey: Ref<number>;
  loading: ComputedRef<boolean>;
  /** A failure worth retrying; a missing material is not one (see `empty`). */
  error: ComputedRef<unknown>;
  /** Nothing to practise: an empty review or mistake book, or a material that does not exist. */
  empty: ComputedRef<boolean>;
  emptyText: ComputedRef<string>;
  retry: () => void;
  markActive: () => void;
  exit: () => void;
  backToListening: () => void;
  switchMode: (mode: ListeningMode) => void;
  practiseAgain: () => void;
}

/** A link without a valid material and mode reads like a material that does not exist. */
const INVALID_LINK = new ApiError('Invalid listening session link', 404, 'material_not_found');

/** Retrying cannot bring back a material that does not exist. */
const isMissingMaterial = (error: unknown): boolean =>
  error instanceof ApiError && error.code === 'material_not_found';

/** Title "material · mode [· review]" and the progress "sentence n / total" of the shell. */
function useShellState(
  config: ListeningSessionConfig | undefined,
  run: ShallowRef<ListeningRun | undefined>,
): ShellState {
  const { t } = useI18n();
  const total = computed(() => run.value?.core.sentences.value.length ?? 0);

  const title = computed(() => {
    if (!config) return t('practice.listeningSession.title');
    return config.scope === 'errors'
      ? t('practice.listeningSession.scopes.errors')
      : (run.value?.resource.data.value?.title ?? '');
  });

  const titleDetail = computed(() => {
    if (!config) return '';
    const review = config.scope === 'review' ? t('practice.listeningSession.scopes.review') : '';
    const parts = [t(`practice.listeningSession.modes.${config.mode}`), review];
    return parts.filter((part) => part !== '').join(' · ');
  });

  const progress = computed(() => {
    const current = run.value;
    if (!current || total.value === 0) return 0;
    if (current.finished.value) return 1;
    const revealed = current.core.phase.value === 'revealed' ? 1 : 0;
    return (current.core.cursor.value + revealed) / total.value;
  });

  const progressLabel = computed(() => {
    const position = (run.value?.core.cursor.value ?? 0) + 1;
    return total.value > 0
      ? t('practice.listeningSession.progress', {
          current: Math.min(position, total.value),
          total: total.value,
        })
      : '';
  });

  return { title, titleDetail, progress, progressLabel };
}

/** The async state of the view: a missing material is shown like an empty run, without retry. */
function useRunState(
  config: ListeningSessionConfig | undefined,
  run: ShallowRef<ListeningRun | undefined>,
): Pick<ListeningSessionView, 'loading' | 'error' | 'empty' | 'emptyText'> {
  const { t } = useI18n();
  const failure = computed(() => (run.value ? run.value.resource.error.value : INVALID_LINK));
  const missing = computed(() => isMissingMaterial(failure.value));
  const nothingToPractise = computed(
    () =>
      run.value?.resource.data.value !== undefined && run.value.core.sentences.value.length === 0,
  );
  return {
    loading: computed(() => run.value?.resource.loading.value ?? false),
    error: computed(() => (missing.value ? undefined : failure.value)),
    empty: computed(() => missing.value || nothingToPractise.value),
    emptyText: computed(() => {
      if (missing.value) return t('practice.apiErrors.material_not_found');
      const scope = config?.scope;
      return scope === 'review' || scope === 'errors'
        ? t(`practice.listeningSession.empty.${scope}`)
        : '';
    }),
  };
}

export function useListeningSession(): ListeningSessionView {
  const navigation = usePracticeNavigation();
  const router = useRouter();
  const route = useRoute();
  /** The URL of this view; navigating anywhere else leaves the run. */
  const path = route.fullPath;
  const config = parseListeningQuery(route.query);
  const run = shallowRef(config ? acquireListeningRun(config) : undefined);
  const runKey = ref(0);
  run.value?.watchRoute(router, path);

  const leave = (): void => run.value?.leave();
  const markActive = (): void => run.value?.timer.markActive();

  function practiseAgain(): void {
    if (!config) return;
    const scope = config.materialId === undefined ? 'errors' : 'review';
    leave();
    if (config.scope !== scope || config.from !== undefined) {
      const material = config.materialId === undefined ? {} : { materialId: config.materialId };
      // Replace: exiting the new run must not lead back to the run that was just finished.
      navigation.openListening({ mode: config.mode, scope, ...material }, { replace: true });
      return;
    }
    // The URL would not change, so there is no navigation: the run is replaced in place.
    run.value = acquireListeningRun(config);
    run.value.watchRoute(router, path);
    runKey.value += 1;
  }

  onMounted(() => window.addEventListener('keydown', markActive, true));
  onBeforeUnmount(() => window.removeEventListener('keydown', markActive, true));

  return {
    ...useShellState(config, run),
    ...useRunState(config, run),
    run,
    runKey,
    retry: () => void run.value?.resource.reload(),
    markActive,
    exit: () => {
      leave();
      navigation.exitSession('listening');
    },
    backToListening: () => {
      leave();
      navigation.openView('listening');
    },
    switchMode: (mode) => {
      if (config?.materialId === undefined || mode === config.mode) return;
      leave();
      // Replace: ✕ in the new mode leaves the session instead of returning to the old mode.
      navigation.openListening({ materialId: config.materialId, mode }, { replace: true });
    },
    practiseAgain,
  };
}
