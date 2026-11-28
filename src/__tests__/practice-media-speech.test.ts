import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../server/http-helpers';
import {
  getSpeechAudioPath,
  normalizeSpeechText,
  speechAudioTarget,
} from '../../server/practice/media/speech-service';

const { hasAudioFile, generateSpeech, saveAudio } = vi.hoisted(() => ({
  hasAudioFile: vi.fn<(relativePath: string) => Promise<boolean>>(),
  generateSpeech: vi.fn(),
  saveAudio: vi.fn<(relativePath: string, audio: Uint8Array) => Promise<string>>(),
}));
vi.mock('../../server/tts-client', () => ({ generateSpeech }));
vi.mock('../../server/audio-storage', () => ({ hasAudioFile, saveAudio }));

const AUDIO = Uint8Array.from([1, 2, 3]);

function expectedPath(accent: string, voice: string, speed: number, text: string): string {
  const hash = createHash('sha256')
    .update(`speech-v1:${accent}:${voice}:${speed}:${text}`)
    .digest('hex');
  return `practice-speech/${accent}/${hash}.mp3`;
}

function captureError(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

beforeEach(() => {
  hasAudioFile.mockReset().mockResolvedValue(false);
  generateSpeech.mockReset().mockResolvedValue({ audio: AUDIO, timestamps: [], durationMs: 0 });
  saveAudio.mockReset().mockImplementation((relativePath) => Promise.resolve(relativePath));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('normalizeSpeechText', () => {
  it.each([
    ['  give   up \n', 'give up'],
    ['ｇｉｖｅ　ｕｐ', 'give up'],
    ['don’t ‘worry’', "don't 'worry'"],
    ['“Hello” (there) [sic] "friend"', 'Hello there sic friend'],
    ['（ｓｌｏｗｌｙ）', 'slowly'],
    ['Wait…', 'Wait...'],
    ['north—south', 'north, south'],
    ['pages 3–5', 'pages 3, 5'],
    ['one — two', 'one , two'],
    ['42', '42'],
  ])('normalises %j to %j', (input, expected) => {
    expect(normalizeSpeechText(input)).toBe(expected);
  });

  it.each([[''], ['   '], ['…'], ['— –'], ['“()”'], ['?!'], ['你好，世界'], ['ちょっと']])(
    'rejects %j as having nothing speakable',
    (input) => {
      const error = captureError(() => normalizeSpeechText(input));
      expect(error).toBeInstanceOf(HttpError);
      expect(error).toMatchObject({ status: 400, code: 'validation_failed' });
    },
  );

  it('accepts 300 characters after normalisation and rejects 301', () => {
    expect(normalizeSpeechText(`${'a'.repeat(300)}   `)).toHaveLength(300);
    expect(captureError(() => normalizeSpeechText('a'.repeat(301)))).toMatchObject({
      status: 400,
      code: 'validation_failed',
    });
  });

  it('measures the limit after quotes are removed', () => {
    expect(normalizeSpeechText(`"${'b'.repeat(300)}"`)).toHaveLength(300);
  });
});

describe('speechAudioTarget', () => {
  it('uses Emma for en-GB and Sarah for en-US', () => {
    expect(speechAudioTarget('hello there', 'en-GB').voice).toBe('bf_emma');
    expect(speechAudioTarget('hello there', 'en-US').voice).toBe('af_sarah');
  });

  it('slows texts of up to three words to 0.88 and speaks longer ones at 1.0', () => {
    expect(speechAudioTarget('look', 'en-GB').speed).toBe(0.88);
    expect(speechAudioTarget('look forward to', 'en-GB').speed).toBe(0.88);
    expect(speechAudioTarget('I look forward to it', 'en-GB').speed).toBe(1);
  });

  it('does not count tokens without letters or digits as words', () => {
    expect(speechAudioTarget('one , two , three', 'en-GB').speed).toBe(0.88);
    expect(speechAudioTarget('well-known state-of-the-art plan', 'en-GB').speed).toBe(0.88);
  });

  it('derives the cache file from version, accent, voice, speed and text', () => {
    expect(speechAudioTarget('look forward to', 'en-GB').relativePath).toBe(
      expectedPath('en-GB', 'bf_emma', 0.88, 'look forward to'),
    );
    expect(speechAudioTarget('I look forward to it', 'en-US').relativePath).toBe(
      expectedPath('en-US', 'af_sarah', 1, 'I look forward to it'),
    );
  });

  it('keeps case in the key and separates the two accents', () => {
    const paths = [
      speechAudioTarget('US', 'en-GB').relativePath,
      speechAudioTarget('us', 'en-GB').relativePath,
      speechAudioTarget('US', 'en-US').relativePath,
    ];
    expect(new Set(paths).size).toBe(3);
    expect(paths[0]).toMatch(/^practice-speech\/en-GB\/[0-9a-f]{64}\.mp3$/);
    expect(paths[2]).toMatch(/^practice-speech\/en-US\/[0-9a-f]{64}\.mp3$/);
  });
});

describe('getSpeechAudioPath', () => {
  const path = expectedPath('en-GB', 'bf_emma', 0.88, "don't stop");

  it('returns a cached file without calling Kokoro', async () => {
    hasAudioFile.mockResolvedValue(true);
    await expect(getSpeechAudioPath('  don’t   stop ', 'en-GB')).resolves.toBe(path);
    expect(hasAudioFile).toHaveBeenCalledWith(path);
    expect(generateSpeech).not.toHaveBeenCalled();
    expect(saveAudio).not.toHaveBeenCalled();
  });

  it('synthesises the normalised text and stores it under the cache path', async () => {
    await expect(getSpeechAudioPath('“don’t stop”', 'en-GB')).resolves.toBe(path);
    expect(generateSpeech).toHaveBeenCalledWith("don't stop", 'bf_emma', 0.88);
    expect(saveAudio).toHaveBeenCalledWith(path, AUDIO);
  });

  it('shares one synthesis between concurrent requests for the same text', async () => {
    let finish: (value: unknown) => void = () => undefined;
    generateSpeech.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const first = getSpeechAudioPath('Good morning, everyone.', 'en-US');
    const second = getSpeechAudioPath('Good   morning, everyone.', 'en-US');
    await vi.waitFor(() => expect(generateSpeech).toHaveBeenCalledTimes(1));
    finish({ audio: AUDIO, timestamps: [], durationMs: 0 });
    const expected = expectedPath('en-US', 'af_sarah', 0.88, 'Good morning, everyone.');
    await expect(Promise.all([first, second])).resolves.toEqual([expected, expected]);
    expect(generateSpeech).toHaveBeenCalledTimes(1);
    expect(saveAudio).toHaveBeenCalledTimes(1);
  });

  it('starts a new synthesis once the previous one has finished', async () => {
    await getSpeechAudioPath('first time', 'en-GB');
    await getSpeechAudioPath('first time', 'en-GB');
    expect(generateSpeech).toHaveBeenCalledTimes(2);
  });

  it('turns a Kokoro failure into 502 tts_unavailable and caches nothing', async () => {
    generateSpeech.mockRejectedValueOnce(new Error('Kokoro 生成失败（500）'));
    const failure = getSpeechAudioPath('broken voice', 'en-GB');
    await expect(failure).rejects.toBeInstanceOf(HttpError);
    await expect(failure).rejects.toMatchObject({ status: 502, code: 'tts_unavailable' });
    expect(saveAudio).not.toHaveBeenCalled();
    await expect(getSpeechAudioPath('broken voice', 'en-GB')).resolves.toBe(
      expectedPath('en-GB', 'bf_emma', 0.88, 'broken voice'),
    );
  });

  it('maps a non-Error rejection to 502 as well', async () => {
    generateSpeech.mockRejectedValueOnce('socket hang up');
    await expect(getSpeechAudioPath('odd failure', 'en-US')).rejects.toMatchObject({
      status: 502,
      code: 'tts_unavailable',
    });
  });

  it('treats empty audio from Kokoro as 502 tts_unavailable and caches nothing', async () => {
    generateSpeech.mockResolvedValueOnce({
      audio: new Uint8Array(),
      timestamps: [],
      durationMs: 0,
    });
    await expect(getSpeechAudioPath('silent answer', 'en-GB')).rejects.toMatchObject({
      status: 502,
      code: 'tts_unavailable',
    });
    expect(saveAudio).not.toHaveBeenCalled();
  });

  it('rejects unspeakable text before touching the cache or Kokoro', async () => {
    await expect(getSpeechAudioPath('…', 'en-GB')).rejects.toMatchObject({
      status: 400,
      code: 'validation_failed',
    });
    expect(hasAudioFile).not.toHaveBeenCalled();
    expect(generateSpeech).not.toHaveBeenCalled();
  });
});
