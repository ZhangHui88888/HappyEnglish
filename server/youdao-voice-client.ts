import type { DictionaryAccent } from '../src/models/learning';

const YOUDAO_VOICE_URL = 'https://dict.youdao.com/dictvoice';
const YOUDAO_ACCENT_TYPES: Record<DictionaryAccent, 1 | 2> = { 'en-GB': 1, 'en-US': 2 };
const REQUEST_TIMEOUT_MS = 5000;
const MIN_AUDIO_BYTES = 512;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

export type WordAudioFormat = 'mp3' | 'wav';

export interface WordAudio {
  audio: Uint8Array;
  format: WordAudioFormat;
}

const startsWith = (audio: Uint8Array, text: string, offset = 0): boolean =>
  [...text].every((char, index) => audio[offset + index] === char.charCodeAt(0));

/**
 * 有道对部分单词返回 WAV 录音（同样标成 `audio/mpeg`），所以按文件头判断格式：MP3 以 ID3 标签
 * 或 MPEG 帧同步开头，WAV 是 `RIFF....WAVE`。其他内容不认。
 */
function audioFormat(audio: Uint8Array): WordAudioFormat | null {
  const [first = 0, second = 0] = audio;
  if (startsWith(audio, 'ID3') || (first === 0xff && (second & 0xe0) === 0xe0)) return 'mp3';
  return startsWith(audio, 'RIFF') && startsWith(audio, 'WAVE', 8) ? 'wav' : null;
}

/**
 * 有道词典的单词发音（mp3 或 wav）。有道没有这个词的发音时返回 null（接口返回 500 JSON）；
 * 网络不通或超时会抛出异常，由调用方决定退避。只发送单词和口音，不带任何用户信息。
 */
export async function fetchYoudaoWordAudio(
  word: string,
  accent: DictionaryAccent,
): Promise<WordAudio | null> {
  const url = `${YOUDAO_VOICE_URL}?audio=${encodeURIComponent(word)}&type=${YOUDAO_ACCENT_TYPES[accent]}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok || !(response.headers.get('content-type') ?? '').startsWith('audio/')) {
    await response.body?.cancel();
    return null;
  }
  const audio = new Uint8Array(await response.arrayBuffer());
  if (audio.byteLength < MIN_AUDIO_BYTES || audio.byteLength > MAX_AUDIO_BYTES) return null;
  const format = audioFormat(audio);
  return format ? { audio, format } : null;
}
