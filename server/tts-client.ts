export interface TtsTimestamp {
  word: string;
  startTime: number;
  endTime: number;
}

export interface GeneratedSpeech {
  audio: Uint8Array;
  timestamps: TtsTimestamp[];
  durationMs: number;
}

const KOKORO_BASE_URL = process.env.KOKORO_BASE_URL || 'http://127.0.0.1:8880';

export async function checkTtsHealth(): Promise<{ ok: boolean; endpoint: string; error?: string }> {
  try {
    const response = await fetch(`${KOKORO_BASE_URL}/v1/audio/voices`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Kokoro 返回 ${response.status}`);
    return { ok: true, endpoint: KOKORO_BASE_URL };
  } catch (error) {
    return {
      ok: false,
      endpoint: KOKORO_BASE_URL,
      error: error instanceof Error ? error.message : 'Kokoro 无法连接',
    };
  }
}

export async function generateSpeech(
  text: string,
  voice: string,
  speed: number,
): Promise<GeneratedSpeech> {
  const response = await fetch(`${KOKORO_BASE_URL}/dev/captioned_speech`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'kokoro',
      input: text,
      voice,
      speed,
      response_format: 'mp3',
      stream: false,
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    throw new Error(`Kokoro 生成失败（${response.status}）：${await response.text()}`);
  }
  const payload = (await response.json()) as {
    audio?: string;
    timestamps?: Array<{
      word?: string;
      start_time?: number;
      end_time?: number;
      start?: number;
      end?: number;
    }>;
  };
  if (!payload.audio) throw new Error('Kokoro 未返回音频');
  const timestamps = (payload.timestamps ?? [])
    .map((item) => ({
      word: item.word ?? '',
      startTime: item.start_time ?? item.start ?? 0,
      endTime: item.end_time ?? item.end ?? 0,
    }))
    .filter((item) => item.endTime > item.startTime);
  const durationMs = Math.ceil((timestamps.at(-1)?.endTime ?? 0) * 1000);
  return {
    audio: Uint8Array.from(Buffer.from(payload.audio, 'base64')),
    timestamps,
    durationMs,
  };
}
