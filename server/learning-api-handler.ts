import type { MediaJob } from '../src/models/learning';
import { audioFileResponse } from './audio-storage';
import { getAudiobookManifest, prepareAudiobookChapter } from './audiobook-service';
import { getPool } from './database';
import { lookupDictionaryEntry } from './dictionary-service';
import { getPronunciationAudio } from './dictionary-pronunciation-service';
import {
  getLearningChapter,
  prepareLearningChapter,
  type AlignmentInput,
} from './learning-service';
import { checkTtsHealth } from './tts-client';
import { listIeltsVocabulary } from './vocabulary-service';

type JsonObject = Record<string, unknown>;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

async function parseJson(request: Request): Promise<JsonObject> {
  const body = (await request.json()) as unknown;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('请求体必须是 JSON 对象');
  }
  return body as JsonObject;
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} 不能为空`);
  return value;
}

async function handleDictionary(request: Request, url: URL): Promise<Response | undefined> {
  if (request.method === 'GET' && url.pathname === '/api/dictionary/lookup') {
    const word = requiredString(url.searchParams.get('word'), 'word');
    return json({ entry: await lookupDictionaryEntry(word) });
  }
  if (request.method === 'GET' && url.pathname === '/api/dictionary/pronunciation') {
    const word = requiredString(url.searchParams.get('word'), 'word');
    const accent = url.searchParams.get('accent');
    if (accent !== 'en-GB' && accent !== 'en-US') {
      return json({ error: 'accent 必须是 en-GB 或 en-US' }, 400);
    }
    const audio = await getPronunciationAudio(word, accent);
    return audioFileResponse(
      request,
      audio.path,
      audio.temporary ? { cacheControl: 'no-store' } : {},
    );
  }
  const audioMatch = url.pathname.match(
    /^\/api\/dictionary\/entries\/(\d+)\/audio\/(en-GB|en-US)$/,
  );
  if (request.method !== 'GET' || !audioMatch) return undefined;
  const result = await getPool().query<{ file_path: string | null; status: string }>(
    `SELECT file_path, status FROM dictionary_audio
      WHERE entry_id = $1 AND accent = $2 ORDER BY updated_at DESC LIMIT 1`,
    [audioMatch[1], audioMatch[2]],
  );
  const audio = result.rows[0];
  if (!audio || audio.status !== 'ready' || !audio.file_path) {
    return json({ error: '单词发音仍在准备中' }, 404);
  }
  return audioFileResponse(request, audio.file_path);
}

async function handleLearning(request: Request, url: URL): Promise<Response | undefined> {
  const match = url.pathname.match(/^\/api\/learning\/chapters\/([^/]+)(?:\/prepare)?$/);
  if (!match) return undefined;
  const chapterId = decodeURIComponent(match[1] ?? '');
  if (request.method === 'GET' && !url.pathname.endsWith('/prepare')) {
    return json(await getLearningChapter(chapterId));
  }
  if (request.method !== 'POST' || !url.pathname.endsWith('/prepare')) return undefined;
  const body = await parseJson(request);
  const alignments = Array.isArray(body.alignments) ? (body.alignments as AlignmentInput[]) : [];
  return json(
    await prepareLearningChapter(requiredString(body.bookId, 'bookId'), chapterId, alignments),
    202,
  );
}

async function handleAudiobook(request: Request, url: URL): Promise<Response | undefined> {
  const prepareMatch = url.pathname.match(/^\/api\/audiobook\/chapters\/([^/]+)\/prepare$/);
  if (request.method === 'POST' && prepareMatch) {
    const body = await parseJson(request);
    return json(
      await prepareAudiobookChapter({
        bookId: requiredString(body.bookId, 'bookId'),
        chapterId: decodeURIComponent(prepareMatch[1] ?? ''),
        ...(typeof body.voiceId === 'string' ? { voiceId: body.voiceId } : {}),
        ...(typeof body.speed === 'number' ? { speed: body.speed } : {}),
      }),
      202,
    );
  }
  const manifestMatch = url.pathname.match(/^\/api\/audiobook\/chapters\/([^/]+)\/manifest$/);
  if (request.method !== 'GET' || !manifestMatch) return undefined;
  const speedParam = url.searchParams.get('speed');
  return json(
    await getAudiobookManifest(
      decodeURIComponent(manifestMatch[1] ?? ''),
      undefined,
      url.searchParams.get('voiceId') || 'bf_emma',
      speedParam ? Number(speedParam) : 0.95,
    ),
  );
}

async function handleMedia(request: Request, url: URL): Promise<Response | undefined> {
  const match = url.pathname.match(/^\/api\/media\/([^/]+)$/);
  if (request.method !== 'GET' || !match) return undefined;
  const result = await getPool().query<{ file_path: string | null; status: string }>(
    'SELECT file_path, status FROM audiobook_segments WHERE id = $1',
    [decodeURIComponent(match[1] ?? '')],
  );
  const segment = result.rows[0];
  if (!segment || segment.status !== 'ready' || !segment.file_path) {
    return json({ error: '听书音频仍在准备中' }, 404);
  }
  return audioFileResponse(request, segment.file_path);
}

async function handleJob(request: Request, url: URL): Promise<Response | undefined> {
  const match = url.pathname.match(/^\/api\/jobs\/([^/]+)$/);
  if (request.method !== 'GET' || !match) return undefined;
  const result = await getPool().query<{
    id: string;
    job_type: MediaJob['type'];
    status: MediaJob['status'];
    attempts: number;
    error: string | null;
  }>('SELECT id, job_type, status, attempts, error FROM media_jobs WHERE id = $1', [
    decodeURIComponent(match[1] ?? ''),
  ]);
  const row = result.rows[0];
  if (!row) return json({ error: '任务不存在' }, 404);
  return json({
    id: row.id,
    type: row.job_type,
    status: row.status,
    attempts: row.attempts,
    ...(row.error ? { error: row.error } : {}),
  } satisfies MediaJob);
}

export async function handleLearningApiRequest(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (request.method === 'GET' && url.pathname === '/api/vocabulary/ielts') {
    return json({ entries: await listIeltsVocabulary() });
  }
  if (request.method === 'GET' && url.pathname === '/api/tts/health') {
    return json(await checkTtsHealth());
  }
  return (
    (await handleDictionary(request, url)) ??
    (await handleLearning(request, url)) ??
    (await handleAudiobook(request, url)) ??
    (await handleMedia(request, url)) ??
    (await handleJob(request, url))
  );
}
