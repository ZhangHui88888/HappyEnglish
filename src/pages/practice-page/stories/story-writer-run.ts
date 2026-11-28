import { effectScope, ref, shallowRef, type Ref } from 'vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { PracticeStory, StoryInput } from 'src/models/practice-plan';
import { generatePracticeStory } from 'src/services/ai/tasks/practice-story-service';
import type { AIModel } from 'src/services/ai/types/ai-model';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import type { PracticeRun } from 'src/services/practice/shared/active-runs';
import { isCancelledError } from 'src/utils/is-cancelled-error';
import { createAiActivity, type AiActivity } from './ai-activity';
import { addStoryWords, type StoryWordsChange } from './story-words';

/**
 * The story writer of the stories view as a run (SPEC rule 18): the chosen words, the AI
 * request, the generated draft and the saved story survive a layout switch of the page.
 */

export type StoryWriterStep = 'generate' | 'save';

export interface StoryWriterFailure {
  step: StoryWriterStep;
  error: unknown;
}

export type StoryWordsNotice = Omit<StoryWordsChange, 'words'>;

export interface StoryWriterRun extends PracticeRun {
  words: Readonly<Ref<readonly string[]>>;
  /** Feedback on the newest addition of words; absent when every word was taken. */
  wordsNotice: Readonly<Ref<StoryWordsNotice | undefined>>;
  /** The step in progress. */
  pending: Readonly<Ref<StoryWriterStep | undefined>>;
  activity: AiActivity;
  failure: Readonly<Ref<StoryWriterFailure | undefined>>;
  /** The newest generated story, with the words and the model it was written with. */
  draft: Readonly<Ref<StoryInput | undefined>>;
  /** The draft as stored, once saved. */
  saved: Readonly<Ref<PracticeStory | undefined>>;
  addWords: (incoming: readonly string[]) => void;
  removeWord: (word: string) => void;
  clearWords: () => void;
  /** Writes a new draft from the current words; a failure keeps the previous draft. */
  generate: (model: AIModel) => Promise<void>;
  cancel: () => void;
  save: () => Promise<void>;
}

function canWriteFrom(words: readonly string[]): boolean {
  const { min, max } = PRACTICE_LIMITS.storyPromptWords;
  return words.length >= min && words.length <= max;
}

export function createStoryWriterRun(): StoryWriterRun {
  const scope = effectScope(true);
  const state = scope.run(() => ({
    words: ref<readonly string[]>([]),
    wordsNotice: ref<StoryWordsNotice>(),
    pending: ref<StoryWriterStep>(),
    activity: createAiActivity(),
    failure: shallowRef<StoryWriterFailure>(),
    draft: shallowRef<StoryInput>(),
    saved: shallowRef<PracticeStory>(),
  }));
  if (!state) throw new Error('The story writer could not be created.');
  const { words, wordsNotice, pending, activity, failure, draft, saved } = state;

  const addWords = (incoming: readonly string[]): void => {
    const { words: next, rejected, overflow } = addStoryWords(words.value, incoming);
    words.value = next;
    wordsNotice.value = rejected.length > 0 || overflow > 0 ? { rejected, overflow } : undefined;
  };

  const removeWord = (word: string): void => {
    words.value = words.value.filter((item) => item !== word);
    wordsNotice.value = undefined;
  };

  const clearWords = (): void => {
    words.value = [];
    wordsNotice.value = undefined;
  };

  const generate = async (model: AIModel): Promise<void> => {
    const chosen = [...words.value];
    if (pending.value || !canWriteFrom(chosen)) return;
    pending.value = 'generate';
    failure.value = undefined;
    try {
      const story = await generatePracticeStory(chosen, model, activity.begin());
      const modelName = model.name.slice(0, PRACTICE_LIMITS.storyModelNameLength);
      draft.value = { ...story, words: chosen, modelName };
      saved.value = undefined;
    } catch (error) {
      if (!isCancelledError(error)) failure.value = { step: 'generate', error };
    } finally {
      activity.end();
      pending.value = undefined;
    }
  };

  const save = async (): Promise<void> => {
    const current = draft.value;
    if (pending.value || !current || saved.value) return;
    pending.value = 'save';
    failure.value = undefined;
    try {
      saved.value = (await PracticePlanApi.createStory(current)).story;
    } catch (error) {
      failure.value = { step: 'save', error };
    } finally {
      pending.value = undefined;
    }
  };

  const dispose = (): void => {
    activity.cancel();
    activity.end();
    scope.stop();
  };

  return {
    ...state,
    addWords,
    removeWord,
    clearWords,
    generate,
    cancel: activity.cancel,
    save,
    dispose,
  };
}
