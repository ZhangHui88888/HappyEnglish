import { computed, ref, type ComputedRef, type Ref } from 'vue';
import type { PracticeAiOptions } from 'src/services/ai/tasks/practice-ai-task';
import {
  createAIProcessingStoreAdapter,
  type AIProcessingStore,
} from 'src/services/ai/tasks/utils/task-types';
import { useAIProcessingStore } from 'src/stores/ai-processing';

/**
 * One running AI request of the stories view (a story, or the example sentences of a chapter):
 * its abort signal, how long it has been running, and what its task in the AI task panel is
 * doing. The panel store is wrapped so the id of the task the AI service creates is known.
 */

/** `waiting` until the model sends its first characters, then `receiving`. */
export type AiActivityPhase = 'waiting' | 'receiving';

type TaskStore = Parameters<typeof createAIProcessingStoreAdapter>[0];

export interface AiActivity {
  running: Readonly<Ref<boolean>>;
  /** Whole seconds since `begin`. */
  elapsedSeconds: Readonly<Ref<number>>;
  phase: ComputedRef<AiActivityPhase>;
  /** Characters the newest task of the activity has received. */
  receivedCharacters: ComputedRef<number>;
  /** Starts the activity; pass the result to the AI service as its options. */
  begin: () => Required<PracticeAiOptions>;
  end: () => void;
  /** Aborts the request; the AI service then rejects with a cancellation error. */
  cancel: () => void;
}

const SECOND = 1000;

/** The panel store, with every new task id reported to `onTask`. */
function trackedStore(store: TaskStore, onTask: (taskId: string) => void): AIProcessingStore {
  const base = createAIProcessingStoreAdapter(store);
  return {
    addTask: async (task) => {
      const taskId = await base.addTask(task);
      onTask(taskId);
      return taskId;
    },
    updateTask: base.updateTask,
    appendThinkingMessage: base.appendThinkingMessage,
    appendOutputContent: base.appendOutputContent,
    removeTask: base.removeTask,
    get activeTasks() {
      return base.activeTasks;
    },
  };
}

export function createAiActivity(store: TaskStore = useAIProcessingStore()): AiActivity {
  const running = ref(false);
  const elapsedSeconds = ref(0);
  const taskId = ref<string>();
  let controller = new AbortController();
  let timer: ReturnType<typeof setInterval> | undefined;

  const tasks = trackedStore(store, (id) => {
    taskId.value = id;
  });
  const task = computed(() => store.activeTasks.find((item) => item.id === taskId.value));
  const phase = computed<AiActivityPhase>(() =>
    task.value?.status === 'processing' ? 'receiving' : 'waiting',
  );
  const receivedCharacters = computed(() => task.value?.outputContent?.length ?? 0);

  const stopTimer = (): void => {
    clearInterval(timer);
    timer = undefined;
  };

  const begin = (): Required<PracticeAiOptions> => {
    stopTimer();
    controller = new AbortController();
    taskId.value = undefined;
    elapsedSeconds.value = 0;
    running.value = true;
    timer = setInterval(() => {
      elapsedSeconds.value += 1;
    }, SECOND);
    return { signal: controller.signal, aiProcessingStore: tasks };
  };

  const end = (): void => {
    stopTimer();
    running.value = false;
  };

  const cancel = (): void => {
    controller.abort();
  };

  return { running, elapsedSeconds, phase, receivedCharacters, begin, end, cancel };
}
