/**
 * What the learner answers in a listening run: a comprehension rating (marking) or a typed
 * sentence (dictation, with "count it as right"). Every answer is stored on the server right
 * away; the server's sentence replaces the run's copy, and the sentence is revealed when the
 * answer belongs to the sentence still on screen. A failed request stays as an inline error.
 */
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import type { ComprehensionRating, DictationResult } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { toLocalDate } from 'src/utils/practice-dates';
import type { ListeningCore, SessionSentence } from './listening-types';

/** Members are plain functions: destructuring them is safe. */
export interface ListeningAnswers {
  /** A request is on its way; answering is paused. */
  busy: Ref<boolean>;
  /** The last failed request, `undefined` after a success. */
  error: Ref<unknown>;
  /** The dictation being typed (kept in the run so a remount does not lose it). */
  draft: Ref<string>;
  /** Diff of the current sentence's dictation. */
  result: ShallowRef<DictationResult | null>;
  /** The current dictation was counted as right. */
  accepted: Ref<boolean>;
  rate: (rating: ComprehensionRating) => Promise<void>;
  submit: () => Promise<void>;
  accept: () => Promise<void>;
  /** Forgets the answer of the current sentence (arrival at another one, "try again"). */
  reset: () => void;
}

type Apply<T> = (value: T, stillCurrent: boolean) => void;

export function createListeningAnswers(core: ListeningCore): ListeningAnswers {
  const busy = ref(false);
  const error = ref<unknown>();
  const draft = ref('');
  const result = shallowRef<DictationResult | null>(null);
  const accepted = ref(false);

  async function send<T>(
    request: (sentence: SessionSentence) => Promise<T>,
    apply: Apply<T>,
  ): Promise<void> {
    const sentence = core.current.value;
    if (!sentence || busy.value) return;
    busy.value = true;
    error.value = undefined;
    try {
      const value = await request(sentence);
      apply(value, core.current.value?.id === sentence.id);
    } catch (cause) {
      error.value = cause;
    } finally {
      busy.value = false;
    }
  }

  const rate = (rating: ComprehensionRating): Promise<void> =>
    send(
      (sentence) => PracticeListeningApi.rateSentence(sentence.id, rating),
      ({ sentence }, stillCurrent) => {
        core.replaceSentence(sentence);
        core.markHandled(sentence.id);
        if (stillCurrent) core.phase.value = 'revealed';
      },
    );

  const submit = (): Promise<void> =>
    send(
      (sentence) =>
        PracticeListeningApi.dictateSentence(sentence.id, {
          input: draft.value,
          localDate: toLocalDate(),
        }),
      (value, stillCurrent) => {
        core.replaceSentence(value.sentence);
        core.markHandled(value.sentence.id);
        if (!stillCurrent) return;
        result.value = value;
        accepted.value = false;
        core.phase.value = 'revealed';
      },
    );

  const accept = (): Promise<void> => {
    if (!result.value || accepted.value) return Promise.resolve();
    return send(
      (sentence) =>
        PracticeListeningApi.dictateSentence(sentence.id, {
          input: draft.value,
          localDate: toLocalDate(),
          accept: true,
        }),
      ({ sentence }, stillCurrent) => {
        core.replaceSentence(sentence);
        if (stillCurrent) accepted.value = true;
      },
    );
  };

  function reset(): void {
    draft.value = '';
    result.value = null;
    accepted.value = false;
    error.value = undefined;
  }

  return { busy, error, draft, result, accepted, rate, submit, accept, reset };
}
