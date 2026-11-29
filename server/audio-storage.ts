import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';

const AUDIO_DATA_DIRECTORY = resolve(
  process.env.HAPPYENGLISH_DATA_DIR || resolve(import.meta.dirname, '../data'),
  'audio',
);

/**
 * 原子地保存音频：先写到同目录的临时文件，写完再改名到目标路径。写到一半失败（磁盘满、API 被停）
 * 时目标路径上不会留下截断的文件——缓存检查和 audioFileResponse 只会看到完整的文件；临时文件
 * 随即删除。空音频直接拒绝。返回相对音频目录的路径（`/` 分隔）。
 */
export async function saveAudio(relativePath: string, audio: Uint8Array): Promise<string> {
  if (audio.byteLength === 0) throw new Error('音频内容为空，未保存');
  const absolutePath = resolveAudioPath(relativePath);
  await mkdir(dirname(absolutePath), { recursive: true });
  const temporaryPath = `${absolutePath}.tmp-${randomUUID()}`;
  try {
    await writeFile(temporaryPath, audio);
    await rename(temporaryPath, absolutePath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
  return relative(AUDIO_DATA_DIRECTORY, absolutePath).split(sep).join('/');
}

/** 音频缓存命中：文件存在且不是空文件（空文件当作没有缓存，需要重新生成）。 */
export async function hasAudioFile(relativePath: string): Promise<boolean> {
  const absolutePath = resolveAudioPath(relativePath);
  try {
    const stats = await stat(absolutePath);
    return stats.isFile() && stats.size > 0;
  } catch {
    return false;
  }
}

export function resolveAudioPath(relativePath: string): string {
  const absolutePath = resolve(AUDIO_DATA_DIRECTORY, relativePath);
  const prefix = `${AUDIO_DATA_DIRECTORY}${sep}`;
  if (absolutePath !== AUDIO_DATA_DIRECTORY && !absolutePath.startsWith(prefix)) {
    throw new Error('音频路径不合法');
  }
  return absolutePath;
}

/** 缓存校验头：浏览器要靠它们合并分段（Range）响应并复用已缓存的音频。 */
export function audioValidatorHeaders(
  size: number,
  modifiedMs: number,
): { etag: string; 'last-modified': string } {
  const modified = Math.trunc(modifiedMs);
  return {
    etag: `"${size}-${modified}"`,
    'last-modified': new Date(modified).toUTCString(),
  };
}

/**
 * The byte range a single-range `Range: bytes=…` header asks for in a file of `size` bytes, or null
 * when it cannot be satisfied (malformed, several ranges, starts past the end, `bytes=-0`).
 * Handles the suffix form `bytes=-N` (the last N bytes) and the open form `bytes=N-`.
 */
export function parseByteRange(
  header: string,
  size: number,
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || size <= 0) return null;
  const [, first = '', last = ''] = match;
  if (first === '') {
    const length = Number(last);
    if (last === '' || length <= 0) return null;
    return { start: Math.max(size - length, 0), end: size - 1 };
  }
  const start = Number(first);
  const end = last === '' ? size - 1 : Math.min(Number(last), size - 1);
  if (!Number.isSafeInteger(start) || start >= size || end < start) return null;
  return { start, end };
}

const IMMUTABLE_AUDIO_CACHE = 'private, max-age=31536000, immutable';

/** 音频类型按扩展名：`.wav` 是 `audio/wav`，其余按 mp3。 */
const audioMimeType = (relativePath: string): string =>
  relativePath.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';

/** `cacheControl` 默认一年不变；内容之后会换成更好版本的音频（临时兜底）传 `no-store`。 */
export async function audioFileResponse(
  request: Request,
  relativePath: string,
  { mimeType = audioMimeType(relativePath), cacheControl = IMMUTABLE_AUDIO_CACHE } = {},
): Promise<Response> {
  const file = Bun.file(resolveAudioPath(relativePath));
  // 空文件不是可用的音频：不能带一年的 immutable 缓存头发出去。
  if (!(await file.exists()) || file.size === 0) {
    return Response.json({ error: '音频文件不存在' }, { status: 404 });
  }
  const range = request.headers.get('range');
  const commonHeaders = {
    'accept-ranges': 'bytes',
    'content-type': mimeType,
    'cache-control': cacheControl,
    ...audioValidatorHeaders(file.size, file.lastModified),
  };
  if (!range) {
    return new Response(file, {
      headers: { ...commonHeaders, 'content-length': String(file.size) },
    });
  }
  const byteRange = parseByteRange(range, file.size);
  if (!byteRange) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${file.size}` },
    });
  }
  const { start, end } = byteRange;
  const chunk = file.slice(start, end + 1);
  return new Response(chunk, {
    status: 206,
    headers: {
      ...commonHeaders,
      'content-length': String(end - start + 1),
      'content-range': `bytes ${start}-${end}/${file.size}`,
    },
  });
}
