import { createHash } from 'node:crypto';
import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type { DictionaryAccent } from '../../../src/models/learning';
import { hasAudioFile, saveAudio } from '../../audio-storage';
import { HttpError } from '../../http-helpers';
import { generateSpeech } from '../../tts-client';

/**
 * Speech for any practice text (phrases, sentences, drill prompts): normalisation, the cache file
 * of a text and on-demand synthesis through Kokoro, de-duplicated inside the process. Only a
 * non-empty cache file counts as cached; new files are written atomically (`saveAudio`).
 */

const CACHE_VERSION = 'speech-v1';
const VOICES: Record<DictionaryAccent, string> = { 'en-GB': 'bf_emma', 'en-US': 'af_sarah' };
/** Texts of up to this many words are synthesised slower, like single-word pronunciations. */
const SHORT_TEXT_WORDS = 3;
const SHORT_TEXT_SPEED = 0.88;
const DEFAULT_SPEED = 1;
/** Kokoro speaks English: Latin letters or digits make a text speakable (Chinese alone does not). */
const SPEAKABLE = /[A-Za-z0-9]/;

const pendingSyntheses = new Map<string, Promise<string>>();

export interface SpeechAudioTarget {
  voice: string;
  speed: number;
  /** Relative to the audio data directory; derived from a hash, never from the text itself. */
  relativePath: string;
}

/**
 * NFKC; curly apostrophes to `'`; quotes, parentheses and brackets removed; `…` to `...`; em and
 * en dashes to `, `; whitespace collapsed and trimmed. Throws HttpError(400, 'validation_failed')
 * when nothing speakable (a Latin letter or digit) remains or the result exceeds 300 characters.
 */
export function normalizeSpeechText(text: string): string {
  const spoken = text
    .normalize('NFKC')
    .replace(/[’‘]/g, "'")
    .replace(/[“”"()[\]]/g, '')
    .replace(/…/g, '...')
    .replace(/[—–]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!SPEAKABLE.test(spoken)) {
    throw new HttpError(400, 'validation_failed', '朗读文本没有可朗读的字母或数字');
  }
  if (spoken.length > PRACTICE_LIMITS.speechTextLength) {
    throw new HttpError(
      400,
      'validation_failed',
      `朗读文本不能超过 ${PRACTICE_LIMITS.speechTextLength} 个字符`,
    );
  }
  return spoken;
}

function spokenWordCount(text: string): number {
  return text.split(' ').filter((token) => SPEAKABLE.test(token)).length;
}

/** Voice, synthesis speed and cache file of an already normalised text. */
export function speechAudioTarget(text: string, accent: DictionaryAccent): SpeechAudioTarget {
  const voice = VOICES[accent];
  const speed = spokenWordCount(text) <= SHORT_TEXT_WORDS ? SHORT_TEXT_SPEED : DEFAULT_SPEED;
  const hash = createHash('sha256')
    .update(`${CACHE_VERSION}:${accent}:${voice}:${speed}:${text}`)
    .digest('hex');
  return { voice, speed, relativePath: `practice-speech/${accent}/${hash}.mp3` };
}

async function synthesize(target: SpeechAudioTarget, text: string): Promise<string> {
  let audio: Uint8Array;
  try {
    audio = (await generateSpeech(text, target.voice, target.speed)).audio;
    if (audio.byteLength === 0) throw new Error('Kokoro 返回了空音频');
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Kokoro 无法连接';
    throw new HttpError(502, 'tts_unavailable', `语音合成失败：${reason}`);
  }
  return await saveAudio(target.relativePath, audio);
}

function startSynthesis(target: SpeechAudioTarget, text: string): Promise<string> {
  const synthesis = synthesize(target, text).finally(() => {
    pendingSyntheses.delete(target.relativePath);
  });
  pendingSyntheses.set(target.relativePath, synthesis);
  return synthesis;
}

/**
 * Relative path (for audioFileResponse) of the audio of `text`, synthesised on the first request.
 * Concurrent requests for the same text share one synthesis. Kokoro failures throw
 * HttpError(502, 'tts_unavailable'); nothing is cached for them.
 */
export async function getSpeechAudioPath(text: string, accent: DictionaryAccent): Promise<string> {
  const spoken = normalizeSpeechText(text);
  const target = speechAudioTarget(spoken, accent);
  const running = pendingSyntheses.get(target.relativePath);
  if (running) return await running;
  if (await hasAudioFile(target.relativePath)) return target.relativePath;
  return await (pendingSyntheses.get(target.relativePath) ?? startSynthesis(target, spoken));
}
