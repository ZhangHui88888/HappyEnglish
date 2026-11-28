import { ApiError } from 'src/services/api-client';
import { practiceErrorKey } from 'src/services/practice-error';

/**
 * Why a request of the stories view failed, as an i18n key. Practice API errors carry a code;
 * errors of the AI layer carry only log text (and the provider's HTTP status), so they are
 * sorted into a few reasons the user can act on.
 */

type AiFailureReason = 'setup' | 'auth' | 'busy' | 'connection' | 'format' | 'service' | 'unknown';

/** Markers in the messages of the AI layer and of failed connections. */
const MESSAGE_REASONS: ReadonlyArray<readonly [RegExp, AiFailureReason]> = [
  [/AI 响应格式错误|AI 返回的文本为空/, 'format'],
  [/所选模型未启用|API Key 不能为空|模型名称不能为空/, 'setup'],
  [/connection|network|fetch|timed? ?out/i, 'connection'],
];

function httpStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) return undefined;
  const { status } = error;
  return typeof status === 'number' && status >= 400 ? status : undefined;
}

function statusReason(status: number): AiFailureReason {
  if (status === 401 || status === 403) return 'auth';
  return status === 429 ? 'busy' : 'service';
}

function aiFailureReason(error: unknown): AiFailureReason {
  const status = httpStatus(error);
  if (status !== undefined) return statusReason(status);
  const message = error instanceof Error ? error.message : '';
  return MESSAGE_REASONS.find(([pattern]) => pattern.test(message))?.[1] ?? 'unknown';
}

/** `practice.apiErrors.<code>` for a practice API error, `practice.stories.aiErrors.<reason>` else. */
export function failureMessageKey(error: unknown): string {
  if (error instanceof ApiError) return practiceErrorKey(error);
  return `practice.stories.aiErrors.${aiFailureReason(error)}`;
}
