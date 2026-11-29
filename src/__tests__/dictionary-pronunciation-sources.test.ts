// @vitest-environment node
import { mkdtempSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PronunciationModule from '../../server/dictionary-pronunciation-service';

const { generateSpeech } = vi.hoisted(() => ({ generateSpeech: vi.fn() }));
vi.mock('../../server/tts-client', () => ({ generateSpeech }));

/** A plausible MP3 body: ID3 header followed by padding up to the minimum size. */
const youdaoMp3 = (fill: number): Uint8Array =>
  Uint8Array.from([0x49, 0x44, 0x33, 4, ...new Array<number>(1020).fill(fill)]);
const KOKORO_MP3 = Uint8Array.from([0xff, 0xfb, 0x90, 0x00, 7, 7, 7]);

const dataDirectory = mkdtempSync(join(tmpdir(), 'happyenglish-pronunciation-'));
const fetchMock = vi.fn<(url: string) => Promise<Response>>();
let service: typeof PronunciationModule;

const audioResponse = (audio: Uint8Array): Response =>
  new Response(new Blob([Uint8Array.from(audio)]), { headers: { 'content-type': 'audio/mpeg' } });
const missResponse = (): Response =>
  Response.json({ status: 500, msg: 'returned null audio' }, { status: 500 });
const stored = async (path: string): Promise<Uint8Array> =>
  new Uint8Array(await readFile(join(dataDirectory, 'audio', path)));

beforeEach(async () => {
  await rm(join(dataDirectory, 'audio'), { recursive: true, force: true });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-28T08:00:00Z'));
  vi.stubEnv('HAPPYENGLISH_DATA_DIR', dataDirectory);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  generateSpeech.mockReset();
  generateSpeech.mockResolvedValue({ audio: KOKORO_MP3, timestamps: [], durationMs: 400 });
  vi.resetModules();
  service = await import('../../server/dictionary-pronunciation-service');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await rm(dataDirectory, { recursive: true, force: true });
});

describe('单词发音音源', () => {
  it('优先取有道词典发音：英式 type=1、美式 type=2，各自缓存', async () => {
    fetchMock.mockImplementation((url) =>
      Promise.resolve(audioResponse(youdaoMp3(url.endsWith('type=1') ? 1 : 2))),
    );

    const british = await service.getPronunciationAudio('issue', 'en-GB');
    const american = await service.getPronunciationAudio('issue', 'en-US');

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://dict.youdao.com/dictvoice?audio=issue&type=1',
      'https://dict.youdao.com/dictvoice?audio=issue&type=2',
    ]);
    expect(british).toMatchObject({ source: 'youdao', temporary: false });
    expect(british.path).toMatch(/^dictionary-click\/en-GB\/[0-9a-f]{64}\.mp3$/);
    expect(american.path).toMatch(/^dictionary-click\/en-US\/[0-9a-f]{64}\.mp3$/);
    expect(await stored(british.path)).toEqual(youdaoMp3(1));
    expect(await stored(american.path)).toEqual(youdaoMp3(2));
    expect(generateSpeech).not.toHaveBeenCalled();
  });

  it('已缓存的词不再请求有道', async () => {
    fetchMock.mockResolvedValueOnce(audioResponse(youdaoMp3(1)));
    const first = await service.getPronunciationAudio('issue', 'en-GB');
    const second = await service.getPronunciationAudio('issue', 'en-GB');
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('同一个词的并发请求只取一次', async () => {
    fetchMock.mockResolvedValueOnce(audioResponse(youdaoMp3(1)));
    const [first, second] = await Promise.all([
      service.getPronunciationAudio('issue', 'en-GB'),
      service.getPronunciationAudio('issue', 'en-GB'),
    ]);
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('所有格的撇号按 URL 编码发送，大小写不同的词分开缓存', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(audioResponse(youdaoMp3(1))));
    const possessive = await service.getPronunciationAudio('Chen’s', 'en-GB');
    const acronym = await service.getPronunciationAudio('US', 'en-GB');
    const pronoun = await service.getPronunciationAudio('us', 'en-GB');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://dict.youdao.com/dictvoice?audio=Chen's&type=1",
    );
    expect(new Set([possessive.path, acronym.path, pronoun.path]).size).toBe(3);
  });

  it('有道没有这个词时用本地合成兜底，一小时内不再为它请求有道', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(missResponse()));

    const audio = await service.getPronunciationAudio('zzxqvkjw', 'en-GB');
    expect(audio).toMatchObject({ source: 'kokoro', temporary: true });
    expect(generateSpeech).toHaveBeenCalledWith('zzxqvkjw', 'bf_emma', 0.88);
    expect(await stored(audio.path)).toEqual(KOKORO_MP3);

    await service.getPronunciationAudio('zzxqvkjw', 'en-GB');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(generateSpeech).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 60 * 60_000 + 1);
    await service.getPronunciationAudio('zzxqvkjw', 'en-GB');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('有道返回 WAV 录音时按 wav 缓存，再次请求不联网', async () => {
    const wav = Uint8Array.from([
      ...[...'RIFF'].map((char) => char.charCodeAt(0)),
      ...[0x46, 0xb8, 0x01, 0x00],
      ...[...'WAVEfmt '].map((char) => char.charCodeAt(0)),
      ...new Array<number>(1024).fill(9),
    ]);
    fetchMock.mockResolvedValueOnce(audioResponse(wav));

    const audio = await service.getPronunciationAudio('guy', 'en-GB');
    expect(audio).toMatchObject({ source: 'youdao', temporary: false });
    expect(audio.path).toMatch(/^dictionary-click\/en-GB\/[0-9a-f]{64}\.wav$/);
    expect(await stored(audio.path)).toEqual(wav);
    expect(await service.getPronunciationAudio('guy', 'en-GB')).toEqual(audio);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(generateSpeech).not.toHaveBeenCalled();
  });

  it('返回的不是音频（过短或文件头不对）时不写入缓存', async () => {
    fetchMock
      .mockResolvedValueOnce(audioResponse(Uint8Array.from([0x49, 0x44, 0x33, 4])))
      .mockResolvedValueOnce(audioResponse(new Uint8Array(2048)));
    expect((await service.getPronunciationAudio('short', 'en-GB')).source).toBe('kokoro');
    expect((await service.getPronunciationAudio('zeros', 'en-GB')).source).toBe('kokoro');
  });

  it('断网时本地合成兜底，一分钟内其他词也不再等有道，之后重新取到词典发音', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const offline = await service.getPronunciationAudio('issue', 'en-GB');
    expect(offline).toMatchObject({ source: 'kokoro', temporary: true });
    expect((await service.getPronunciationAudio('ocean', 'en-GB')).source).toBe('kokoro');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 60_001);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(audioResponse(youdaoMp3(1)));
    const online = await service.getPronunciationAudio('issue', 'en-GB');
    expect(online).toMatchObject({ source: 'youdao', temporary: false });
    expect(online.path).not.toBe(offline.path);
  });

  it('WORD_AUDIO_SOURCE=kokoro 时只用本地合成，音频可长期缓存', async () => {
    vi.stubEnv('WORD_AUDIO_SOURCE', 'kokoro');
    const audio = await service.getPronunciationAudio('issue', 'en-US');
    expect(audio).toMatchObject({ source: 'kokoro', temporary: false });
    expect(generateSpeech).toHaveBeenCalledWith('issue', 'af_sarah', 0.88);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('有道和本地合成都失败时把错误交给调用方', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    generateSpeech.mockRejectedValue(new Error('Kokoro 生成失败（503）'));
    await expect(service.getPronunciationAudio('issue', 'en-GB')).rejects.toThrow('Kokoro');
    generateSpeech.mockResolvedValue({ audio: KOKORO_MP3, timestamps: [], durationMs: 400 });
    await expect(service.getPronunciationAudio('issue', 'en-GB')).resolves.toMatchObject({
      source: 'kokoro',
    });
  });
});
