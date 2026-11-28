import { AIServiceFactory } from 'src/services/ai/ai-service-factory';
import { buildPracticeJsonRetryPrompt } from 'src/services/ai/tasks/prompts/practice-common';
import {
  createTaskChunkForwarder,
  createUnifiedAbortController,
} from 'src/services/ai/tasks/utils/stream-handler';
import {
  createAIProcessingStoreAdapter,
  type AIProcessingStore,
} from 'src/services/ai/tasks/utils/task-types';
import type { AIModel } from 'src/services/ai/types/ai-model';
import type { AIServiceConfig, ChatMessage } from 'src/services/ai/types/ai-service';
import { useAIModelsStore } from 'src/stores/ai-models';
import { useAIProcessingStore } from 'src/stores/ai-processing';
import { getErrorMessage, toError } from 'src/utils/error-message';
import { isCancelledError } from 'src/utils/is-cancelled-error';

/**
 * Shared runner of the practice-suite AI tasks (story, example sentences), modelled on
 * term-translation-service: one task of type 'other' in the AI task panel, cancellable through the
 * caller's signal and the panel, the reply streamed into the panel, and up to three correction
 * requests (with the conversation so far) when the reply does not parse or validate
 * (`practice-ai-json.ts` reads the JSON). Task-panel texts are Chinese like those of every other
 * AI task (the panel is not localised).
 */

export interface PracticeAiOptions {
  signal?: AbortSignal;
  /** Task panel the run is registered in; defaults to the app's ai-processing store. */
  aiProcessingStore?: AIProcessingStore;
}

export interface PracticeJsonTask<T> {
  model: AIModel;
  messages: ChatMessage[];
  runningMessage: string;
  doneMessage: string;
  /** Parses and validates a reply; throwing asks for a corrected reply (the message says why). */
  parse: (text: string) => T;
  /** Prompt of one extra request when a valid value still lacks something; asked at most once. */
  followUp?: (value: T) => string | undefined;
}

interface RunContext {
  store: AIProcessingStore;
  taskId: string;
  signal: AbortSignal;
}

type ParseResult<T> = { value: T } | { reason: string };

const MAX_JSON_RETRIES = 3;
/** First request, the correction requests and the one follow-up. */
const MAX_REQUESTS = MAX_JSON_RETRIES + 2;

/** Model of the practice AI features: the assistant default, else the translation default. */
export async function resolvePracticeModel(): Promise<AIModel | undefined> {
  const models = useAIModelsStore();
  await models.loadModels();
  return models.getDefaultModelForTask('assistant') ?? models.getDefaultModelForTask('translation');
}

function practiceTemperature(model: AIModel): number {
  const task = model.isDefault.assistant?.enabled
    ? model.isDefault.assistant
    : model.isDefault.translation;
  return task?.temperature ?? model.temperature;
}

function buildConfig(model: AIModel, signal: AbortSignal): AIServiceConfig {
  const config: AIServiceConfig = {
    apiKey: model.apiKey,
    baseUrl: model.baseUrl,
    model: model.model,
    temperature: practiceTemperature(model),
    signal,
    useCorsProxy: model.useCorsProxy,
  };
  if (model.customHeaders) config.customHeaders = model.customHeaders;
  return config;
}

function cancelledError(): Error {
  const error = new Error('请求已取消');
  error.name = 'AbortError';
  return error;
}

function tryParse<T>(parse: (text: string) => T, text: string): ParseResult<T> {
  try {
    return { value: parse(text) };
  } catch (error) {
    return { reason: getErrorMessage(error) };
  }
}

/** One streamed request; an abort before it starts or while it runs rejects as cancelled. */
async function requestReply(
  task: Pick<PracticeJsonTask<unknown>, 'model' | 'runningMessage'>,
  context: RunContext,
  messages: ChatMessage[],
): Promise<string> {
  if (context.signal.aborted) throw cancelledError();
  const result = await AIServiceFactory.getService(task.model.provider).generateText(
    buildConfig(task.model, context.signal),
    { messages },
    createTaskChunkForwarder({
      aiProcessingStore: context.store,
      taskId: context.taskId,
      finalSignal: context.signal,
      processingMessage: task.runningMessage,
    }),
  );
  // A provider may still resolve after the abort (OpenAI-compatible cancellation is cooperative).
  if (context.signal.aborted) throw cancelledError();
  return result.text;
}

async function requestValidValue<T>(task: PracticeJsonTask<T>, context: RunContext): Promise<T> {
  const history = [...task.messages];
  let corrections = 0;
  let accepted: { value: T } | undefined;
  for (let request = 0; request < MAX_REQUESTS; request += 1) {
    const reply = await requestReply(task, context, [...history]);
    const parsed = tryParse(task.parse, reply);
    let nextPrompt: string | undefined;
    if ('reason' in parsed) {
      // A failed follow-up keeps the answer it improves on.
      if (corrections >= MAX_JSON_RETRIES && accepted) return accepted.value;
      if (corrections >= MAX_JSON_RETRIES) {
        throw new Error(`AI 响应格式错误：${parsed.reason}。已达到最大重试次数。`);
      }
      corrections += 1;
      nextPrompt = buildPracticeJsonRetryPrompt(parsed.reason);
    } else {
      nextPrompt = accepted ? undefined : task.followUp?.(parsed.value);
      if (nextPrompt === undefined) return parsed.value;
      accepted = { value: parsed.value };
    }
    history.push({ role: 'assistant', content: reply }, { role: 'user', content: nextPrompt });
  }
  throw new Error('AI 响应格式错误：已达到最大请求次数。');
}

function markTaskStopped(context: RunContext, error: unknown): void {
  const { store, taskId, signal } = context;
  if (!signal.aborted && !isCancelledError(error)) {
    void store.updateTask(taskId, { status: 'error', message: getErrorMessage(error) });
    return;
  }
  // Stopping in the AI panel already set 'cancelled' (stopTask); only a caller abort is new here.
  if (store.activeTasks.find((item) => item.id === taskId)?.status !== 'cancelled') {
    void store.updateTask(taskId, { status: 'cancelled', message: '已取消' });
  }
}

/** Runs one practice AI task and resolves with the validated value (see the module comment). */
export async function runPracticeJsonTask<T>(
  task: PracticeJsonTask<T>,
  options?: PracticeAiOptions,
): Promise<T> {
  if (!task.model.enabled) throw new Error('所选模型未启用');
  const store =
    options?.aiProcessingStore ?? createAIProcessingStoreAdapter(useAIProcessingStore());
  const taskId = await store.addTask({
    type: 'other',
    modelName: task.model.name,
    status: 'thinking',
    message: task.runningMessage,
    thinkingMessage: '',
  });
  const taskAbort = store.activeTasks.find((item) => item.id === taskId)?.abortController;
  const { controller, cleanup } = createUnifiedAbortController(options?.signal, taskAbort);
  const context: RunContext = { store, taskId, signal: controller.signal };
  try {
    const value = await requestValidValue(task, context);
    void store.updateTask(taskId, { status: 'end', message: task.doneMessage });
    return value;
  } catch (error) {
    markTaskStopped(context, error);
    throw controller.signal.aborted ? cancelledError() : toError(error);
  } finally {
    cleanup();
  }
}
