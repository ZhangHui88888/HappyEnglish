import { apiRequest } from 'src/services/api-client';

/**
 * Asks `GET /api/tts/health` whether the speech service (Kokoro) runs (SPEC 6.10). True only for a
 * clear "not ok"; an unreachable check or an odd answer gives false, since a play that fails then
 * reports its own problem. Never rejects.
 */
export async function isSpeechServiceDown(): Promise<boolean> {
  try {
    return (await apiRequest<{ ok?: unknown }>('/tts/health')).ok === false;
  } catch {
    return false;
  }
}
