import { createHash } from 'node:crypto';
import type { DictionaryAccent } from '../src/models/learning';
import { hasAudioFile, saveAudio } from './audio-storage';
import { generateSpeech } from './tts-client';
import { fetchYoudaoWordAudio, type WordAudio, type WordAudioFormat } from './youdao-voice-client';

const YOUDAO_CACHE_VERSION = 'youdao-v1';
const PRONUNCIATION_CACHE_VERSION = 'surface-v1';
const PRONUNCIATION_VOICES: Record<DictionaryAccent, string> = {
  'en-GB': 'bf_emma',
  'en-US': 'af_sarah',
};
/** 有道连不上（断网、超时）之后，这段时间内所有单词直接用本地合成，不再逐个等超时。 */
const YOUDAO_OUTAGE_BACKOFF_MS = 60_000;
/** 有道没有某个词的发音时，这段时间内不再为这个词重复请求。 */
const YOUDAO_MISS_BACKOFF_MS = 60 * 60_000;

export interface PronunciationAudio {
  path: string;
  source: 'youdao' | 'kokoro';
  /** 有道暂时取不到时的本地合成兜底：响应不能被浏览器长期缓存，下次要重新取词典发音。 */
  temporary: boolean;
}

const pendingPronunciations = new Map<string, Promise<PronunciationAudio>>();
const youdaoMissRetryAt = new Map<string, number>();
let youdaoOutageRetryAt = 0;

/** `WORD_AUDIO_SOURCE=kokoro` 关闭在线词典音源，单词发音只用本地 Kokoro 合成。 */
function youdaoEnabled(): boolean {
  return (process.env.WORD_AUDIO_SOURCE ?? 'youdao').trim().toLowerCase() !== 'kokoro';
}

export function normalizePronunciationWord(value: string): string {
  const normalized = value.trim().replace(/[’]/g, "'");
  if (!/^[A-Za-z]+(?:['-][A-Za-z]+)*$/.test(normalized)) {
    throw new Error('发音文本必须是单个英文单词');
  }
  return normalized;
}

export function pronunciationVoice(accent: DictionaryAccent): string {
  return PRONUNCIATION_VOICES[accent];
}

function audioPath(
  accent: DictionaryAccent,
  cacheKey: string,
  format: WordAudioFormat = 'mp3',
): string {
  return `dictionary-click/${accent}/${cacheKey}.${format}`;
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** 有道音频按实际大小写缓存（`US` 与 `us` 读音不同）。取不到返回 null，不抛异常。 */
async function youdaoPronunciation(word: string, accent: DictionaryAccent): Promise<string | null> {
  const cacheKey = hash(`${YOUDAO_CACHE_VERSION}:${accent}:${word}`);
  // 有道按词返回 mp3 或 wav，缓存文件保留原格式。
  for (const format of ['mp3', 'wav'] as const) {
    const cachedPath = audioPath(accent, cacheKey, format);
    if (await hasAudioFile(cachedPath)) return cachedPath;
  }

  const now = Date.now();
  if (now < youdaoOutageRetryAt || now < (youdaoMissRetryAt.get(cacheKey) ?? 0)) return null;
  let fetched: WordAudio | null;
  try {
    fetched = await fetchYoudaoWordAudio(word, accent);
  } catch {
    youdaoOutageRetryAt = Date.now() + YOUDAO_OUTAGE_BACKOFF_MS;
    return null;
  }
  if (!fetched) {
    youdaoMissRetryAt.set(cacheKey, Date.now() + YOUDAO_MISS_BACKOFF_MS);
    return null;
  }
  youdaoMissRetryAt.delete(cacheKey);
  return saveAudio(audioPath(accent, cacheKey, fetched.format), fetched.audio);
}

async function kokoroPronunciation(word: string, accent: DictionaryAccent): Promise<string> {
  const voice = pronunciationVoice(accent);
  const cacheKey = hash(`${PRONUNCIATION_CACHE_VERSION}:${accent}:${voice}:${word.toLowerCase()}`);
  const relativePath = audioPath(accent, cacheKey);
  if (await hasAudioFile(relativePath)) return relativePath;
  const speech = await generateSpeech(word, voice, 0.88);
  return saveAudio(relativePath, speech.audio);
}

/**
 * 单词发音音频：优先用有道词典的发音并缓存到本地；有道取不到（断网、超时、没有这个词）时
 * 回落到本地 Kokoro 合成。两种音频各自缓存，网络恢复后同一个词会重新取到词典发音。
 */
export async function getPronunciationAudio(
  word: string,
  accent: DictionaryAccent,
): Promise<PronunciationAudio> {
  const spokenWord = normalizePronunciationWord(word);
  const pendingKey = `${accent}:${spokenWord}`;
  const existing = pendingPronunciations.get(pendingKey);
  if (existing) return existing;

  const resolveAudio = async (): Promise<PronunciationAudio> => {
    const online = youdaoEnabled();
    const youdaoPath = online ? await youdaoPronunciation(spokenWord, accent) : null;
    if (youdaoPath) return { path: youdaoPath, source: 'youdao', temporary: false };
    const path = await kokoroPronunciation(spokenWord, accent);
    return { path, source: 'kokoro', temporary: online };
  };
  const pending = resolveAudio().finally(() => pendingPronunciations.delete(pendingKey));
  pendingPronunciations.set(pendingKey, pending);
  return pending;
}
