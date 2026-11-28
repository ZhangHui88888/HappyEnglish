import { createHash } from 'node:crypto';
import type { DictionaryAccent } from '../src/models/learning';
import { resolveAudioPath, saveAudio } from './audio-storage';
import { generateSpeech } from './tts-client';

const PRONUNCIATION_CACHE_VERSION = 'surface-v1';
const PRONUNCIATION_VOICES: Record<DictionaryAccent, string> = {
  'en-GB': 'bf_emma',
  'en-US': 'af_sarah',
};
const pendingPronunciations = new Map<string, Promise<string>>();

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

export async function getPronunciationAudioPath(
  word: string,
  accent: DictionaryAccent,
): Promise<string> {
  const spokenWord = normalizePronunciationWord(word);
  const voice = pronunciationVoice(accent);
  const cacheKey = createHash('sha256')
    .update(`${PRONUNCIATION_CACHE_VERSION}:${accent}:${voice}:${spokenWord.toLowerCase()}`)
    .digest('hex');
  const relativePath = `dictionary-click/${accent}/${cacheKey}.mp3`;
  if (await Bun.file(resolveAudioPath(relativePath)).exists()) return relativePath;

  const existing = pendingPronunciations.get(cacheKey);
  if (existing) return existing;
  const generation = generateSpeech(spokenWord, voice, 0.88)
    .then((speech) => saveAudio(relativePath, speech.audio))
    .finally(() => pendingPronunciations.delete(cacheKey));
  pendingPronunciations.set(cacheKey, generation);
  return generation;
}
