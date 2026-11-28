import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';

export const AUDIO_DATA_DIRECTORY = resolve(
  process.env.HAPPYENGLISH_DATA_DIR || resolve(import.meta.dirname, '../data'),
  'audio',
);

export async function saveAudio(relativePath: string, audio: Uint8Array): Promise<string> {
  const absolutePath = resolveAudioPath(relativePath);
  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, audio);
  return relative(AUDIO_DATA_DIRECTORY, absolutePath).split(sep).join('/');
}

export function resolveAudioPath(relativePath: string): string {
  const absolutePath = resolve(AUDIO_DATA_DIRECTORY, relativePath);
  const prefix = `${AUDIO_DATA_DIRECTORY}${sep}`;
  if (absolutePath !== AUDIO_DATA_DIRECTORY && !absolutePath.startsWith(prefix)) {
    throw new Error('音频路径不合法');
  }
  return absolutePath;
}

export async function audioFileResponse(
  request: Request,
  relativePath: string,
  mimeType = 'audio/mpeg',
): Promise<Response> {
  const file = Bun.file(resolveAudioPath(relativePath));
  if (!(await file.exists())) return Response.json({ error: '音频文件不存在' }, { status: 404 });
  const range = request.headers.get('range');
  const commonHeaders = {
    'accept-ranges': 'bytes',
    'content-type': mimeType,
    'cache-control': 'private, max-age=31536000, immutable',
  };
  if (!range) {
    return new Response(file, {
      headers: { ...commonHeaders, 'content-length': String(file.size) },
    });
  }
  const match = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return new Response(null, { status: 416 });
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) {
    return new Response(null, { status: 416 });
  }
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
