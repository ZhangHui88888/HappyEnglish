// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AudioStorageModule from '../../server/audio-storage';

type AudioStorage = typeof AudioStorageModule;

/** The next audio write stops after one byte with ENOSPC, like a full disk. */
const { failNextWrite } = vi.hoisted(() => ({ failNextWrite: { value: false } }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  const interruptible: typeof actual.writeFile = async (file, data, options) => {
    if (!failNextWrite.value) return actual.writeFile(file, data, options);
    failNextWrite.value = false;
    await actual.writeFile(file, (data as Uint8Array).subarray(0, 1));
    throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
  };
  return { ...actual, writeFile: interruptible };
});

const AUDIO = Uint8Array.from([73, 68, 51, 4, 0]);
const PATH = 'practice-speech/en-GB/abc.mp3';

let dataDirectory: string;
let storage: AudioStorage;

const audioDirectory = () => join(dataDirectory, 'audio', 'practice-speech', 'en-GB');
const target = () => join(audioDirectory(), 'abc.mp3');

async function filesInAudioDirectory(): Promise<string[]> {
  return existsSync(audioDirectory()) ? (await readdir(audioDirectory())).sort() : [];
}

/** Enough of `Bun.file` for audioFileResponse, backed by the real file. */
function stubBunFile(): void {
  vi.stubGlobal('Bun', {
    file: (path: string) => {
      const exists = existsSync(path);
      return Object.assign(new Blob(exists ? [readFileSync(path)] : []), {
        exists: () => Promise.resolve(exists),
        lastModified: exists ? statSync(path).mtimeMs : 0,
      });
    },
  });
}

beforeAll(async () => {
  dataDirectory = mkdtempSync(join(tmpdir(), 'happyenglish-audio-'));
  vi.stubEnv('HAPPYENGLISH_DATA_DIR', dataDirectory);
  vi.resetModules();
  storage = await import('../../server/audio-storage');
});

beforeEach(async () => {
  failNextWrite.value = false;
  await rm(join(dataDirectory, 'audio'), { recursive: true, force: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDirectory, { recursive: true, force: true });
});

describe('saveAudio', () => {
  it('stores the audio at its path and leaves no temporary file', async () => {
    await expect(storage.saveAudio(PATH, AUDIO)).resolves.toBe(PATH);
    expect(new Uint8Array(await readFile(target()))).toEqual(AUDIO);
    expect(await filesInAudioDirectory()).toEqual(['abc.mp3']);
  });

  it('leaves no truncated file behind when the write fails half way', async () => {
    failNextWrite.value = true;
    await expect(storage.saveAudio(PATH, AUDIO)).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(await filesInAudioDirectory()).toEqual([]);
    expect(await storage.hasAudioFile(PATH)).toBe(false);
  });

  it('replaces an earlier file, for example an empty one, in one step', async () => {
    await mkdir(audioDirectory(), { recursive: true });
    await writeFile(target(), new Uint8Array());
    await storage.saveAudio(PATH, AUDIO);
    expect(new Uint8Array(await readFile(target()))).toEqual(AUDIO);
    expect(await filesInAudioDirectory()).toEqual(['abc.mp3']);
  });

  it('refuses empty audio and writes nothing', async () => {
    await expect(storage.saveAudio(PATH, new Uint8Array())).rejects.toThrow('音频内容为空');
    expect(await filesInAudioDirectory()).toEqual([]);
  });

  it('refuses a path outside the audio directory', async () => {
    await expect(storage.saveAudio('../outside.mp3', AUDIO)).rejects.toThrow('音频路径不合法');
    expect(existsSync(join(dataDirectory, 'outside.mp3'))).toBe(false);
  });
});

describe('hasAudioFile', () => {
  it('counts only a non-empty file as cached audio', async () => {
    expect(await storage.hasAudioFile(PATH)).toBe(false);
    await mkdir(audioDirectory(), { recursive: true });
    await writeFile(target(), new Uint8Array());
    expect(await storage.hasAudioFile(PATH)).toBe(false);
    await writeFile(target(), AUDIO);
    expect(await storage.hasAudioFile(PATH)).toBe(true);
    expect(await storage.hasAudioFile('practice-speech/en-GB')).toBe(false);
  });
});

describe('audioFileResponse', () => {
  const request = () => new Request('http://localhost/api/practice/speech');

  it('answers 404 without a year-long cache header for an empty file', async () => {
    stubBunFile();
    await mkdir(audioDirectory(), { recursive: true });
    await writeFile(target(), new Uint8Array());
    const response = await storage.audioFileResponse(request(), PATH);
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBeNull();
  });

  it('serves a stored file with its length and the immutable cache header', async () => {
    stubBunFile();
    await storage.saveAudio(PATH, AUDIO);
    const response = await storage.audioFileResponse(request(), PATH);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe(String(AUDIO.byteLength));
    expect(response.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(AUDIO);
  });

  it('serves a temporary file with the cache header the caller asks for', async () => {
    stubBunFile();
    await storage.saveAudio(PATH, AUDIO);
    const response = await storage.audioFileResponse(request(), PATH, { cacheControl: 'no-store' });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
  });

  it('serves a .wav file as audio/wav', async () => {
    stubBunFile();
    const path = 'dictionary-click/en-GB/abc.wav';
    await storage.saveAudio(path, AUDIO);
    const response = await storage.audioFileResponse(request(), path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('audio/wav');
  });
});
