import { computed, ref, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { VocabTest, VocabTestKind } from 'src/models/practice-plan';
import {
  useAsyncResource,
  type AsyncResource,
} from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { releaseRun } from 'src/services/practice/shared/active-runs';
import { toLocalDate } from 'src/utils/practice-dates';
import {
  forgetAnswers,
  savedAnswerCount,
} from 'src/pages/practice-session/vocab-test/vocab-test-answers';
import { vocabTestRunKey } from 'src/pages/practice-session/vocab-test/vocab-test-run';
import { usePlanConfirm } from '../plan/usePlanConfirm';

export interface VocabTestLists {
  /** Finished tests of both kinds, newest first (the history). */
  finished: VocabTest[];
  /** Tests that were started and never finished, newest first. */
  unfinished: VocabTest[];
  /** The newest finished test of each kind that has one, also when the history lacks it. */
  latest: VocabTest[];
}

/** What one kind's card shows. */
export interface VocabTestCardModel {
  kind: VocabTestKind;
  /** The newest finished test of the kind. */
  latest: VocabTest | undefined;
  /** The newest unfinished test of the kind, which can be resumed. */
  unfinished: VocabTest | undefined;
  /** Answers saved in this browser for `unfinished`. */
  answered: number;
  /** A new test of this kind is being created. */
  starting: boolean;
  /** Why the last start of this kind failed. */
  error: unknown;
}

export interface VocabTestOverview {
  lists: AsyncResource<VocabTestLists>;
  cards: ComputedRef<VocabTestCardModel[]>;
  start: (kind: VocabTestKind) => Promise<void>;
  open: (testId: number) => void;
  /** Asks, then starts the card's unfinished test over from its first question. */
  restart: (card: VocabTestCardModel) => void;
}

const KINDS: readonly VocabTestKind[] = ['listening', 'reading'];

/**
 * The history (newest finished tests of both kinds), the unfinished tests and, per kind, its
 * newest finished tests: twenty tests of one kind must not hide the other kind's estimate.
 */
async function loadLists(): Promise<VocabTestLists> {
  const [finished, unfinished, ...perKind] = await Promise.all([
    PracticePlanApi.listVocabTests(),
    PracticePlanApi.listVocabTests({ unfinished: true }),
    ...KINDS.map((kind) => PracticePlanApi.listVocabTests({ kind })),
  ]);
  const latest = KINDS.flatMap((kind, index) => {
    const test = perKind[index]?.tests.find((candidate) => candidate.kind === kind);
    return test ? [test] : [];
  });
  return { finished: finished.tests, unfinished: unfinished.tests, latest };
}

/** Data and actions of the vocabulary test overview (`/practice/vocab-test`). */
export function useVocabTestOverview(): VocabTestOverview {
  const { t } = useI18n();
  const ask = usePlanConfirm();
  const { openVocabTest } = usePracticeNavigation();
  const lists = useAsyncResource(loadLists);
  const starting = ref<VocabTestKind | null>(null);
  const failedStart = ref<{ kind: VocabTestKind; error: unknown } | null>(null);

  const cardOf = (kind: VocabTestKind, data: VocabTestLists | undefined): VocabTestCardModel => {
    const ofKind = (test: VocabTest): boolean => test.kind === kind;
    const unfinished = data?.unfinished.find(ofKind);
    return {
      kind,
      latest: data?.latest.find(ofKind) ?? data?.finished.find(ofKind),
      unfinished,
      answered: unfinished ? savedAnswerCount(unfinished.id) : 0,
      starting: starting.value === kind,
      error: failedStart.value?.kind === kind ? failedStart.value.error : undefined,
    };
  };

  const cards = computed(() => KINDS.map((kind) => cardOf(kind, lists.data.value)));

  async function start(kind: VocabTestKind): Promise<void> {
    if (starting.value !== null) return;
    starting.value = kind;
    failedStart.value = null;
    try {
      const run = await PracticePlanApi.startVocabTest({ kind, localDate: toLocalDate() });
      openVocabTest(run.test.id);
    } catch (error) {
      failedStart.value = { kind, error: error ?? new Error('Starting the test failed') };
    } finally {
      starting.value = null;
    }
  }

  // Starting over keeps the test (no orphaned unfinished test): its answers are cleared and a
  // run still registered for it is dropped, so the session begins at question 1.
  function restart({ unfinished: test, answered }: VocabTestCardModel): void {
    if (!test) return;
    ask({
      header: t('practice.test.overview.restartHeader'),
      message: t('practice.test.overview.restartMessage', {
        count: answered,
        total: test.questionCount,
      }),
      acceptLabel: t('practice.common.actions.restart'),
      accept: () => {
        forgetAnswers(test.id);
        releaseRun(vocabTestRunKey(test.id));
        openVocabTest(test.id);
      },
    });
  }

  return { lists, cards, start, open: openVocabTest, restart };
}
