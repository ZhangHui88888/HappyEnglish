import type { Novel, Paragraph } from '../src/models/novel';
import { getPool, withTransaction } from './database';
import { upsertBook, upsertChapterContent } from './library-persistence';
import { handleLearningApiRequest } from './learning-api-handler';
import { prepareLearningChapter } from './learning-service';
import { handlePracticeApiRequest } from './practice/practice-api-handler';

const MAX_REQUEST_BYTES = 25 * 1024 * 1024;
type JsonObject = Record<string, unknown>;

function response(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function noContent(): Response {
  return new Response(null, { status: 204 });
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} 不能为空`);
  return value;
}

function parseBook(value: unknown): Novel {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('book 必须是对象');
  const book = value as Novel;
  requireString(book.id, 'book.id');
  requireString(book.title, 'book.title');
  return book;
}

function parseBooks(value: unknown): Novel[] {
  if (!Array.isArray(value)) throw new Error('books 必须是数组');
  return value.map(parseBook);
}

function parseDate(value: unknown, name: string): Date {
  const raw = requireString(value, name);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw new Error(`${name} 不是有效时间`);
  return parsed;
}

function parseIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((id) => typeof id === 'string')) {
    throw new Error('ids 必须是字符串数组');
  }
  return value;
}

function parseChapterContentItems(value: unknown): Array<{
  chapterId: string;
  bookId: string;
  content: Paragraph[];
}> {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) {
    throw new Error('items 必须是 1 至 50 项的章节内容数组');
  }
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('章节内容项必须是对象');
    }
    const record = item as JsonObject;
    const chapterId = requireString(record.chapterId, 'chapterId');
    const bookId = requireString(record.bookId, 'bookId');
    if (!Array.isArray(record.content)) throw new Error('content 必须是段落数组');
    return { chapterId, bookId, content: record.content as Paragraph[] };
  });
}

function matchResourceId(pathname: string, pattern: RegExp): string | undefined {
  const match = pathname.match(pattern);
  return match ? decodeURIComponent(match[1] || '') : undefined;
}

async function parseJson(request: Request): Promise<JsonObject> {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_REQUEST_BYTES) throw new Error('请求内容超过 25MB 限制');
  const body = (await request.json()) as unknown;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('请求体必须是 JSON 对象');
  }
  return body as JsonObject;
}

async function handleHealth(request: Request, pathname: string): Promise<Response | undefined> {
  if (request.method !== 'GET' || pathname !== '/api/health') return undefined;
  await getPool().query('SELECT 1');
  return response({ status: 'ok' });
}

async function handleBookCollection(
  request: Request,
  pathname: string,
): Promise<Response | undefined> {
  if (pathname !== '/api/books') return undefined;
  if (request.method === 'GET') {
    const result = await getPool().query<{ book_data: Novel }>(
      'SELECT book_data FROM books ORDER BY last_edited_at DESC',
    );
    return response(result.rows.map((row) => row.book_data));
  }
  if (request.method === 'DELETE') {
    await getPool().query('DELETE FROM books');
    return noContent();
  }
  return undefined;
}

async function handleBulkBooks(request: Request, pathname: string): Promise<Response | undefined> {
  if (request.method !== 'PUT' || pathname !== '/api/books/bulk') return undefined;
  const books = parseBooks((await parseJson(request)).books);
  await withTransaction(async (client) => {
    for (const book of books) await upsertBook(client, book, true);
  });
  return noContent();
}

async function handleBookItem(request: Request, pathname: string): Promise<Response | undefined> {
  const id = matchResourceId(pathname, /^\/api\/books\/([^/]+)$/);
  if (id === undefined) return undefined;
  if (request.method === 'GET') {
    const result = await getPool().query<{ book_data: Novel }>(
      'SELECT book_data FROM books WHERE id = $1',
      [id],
    );
    return response(result.rows[0]?.book_data);
  }
  if (request.method === 'PUT') {
    const body = await parseJson(request);
    const book = parseBook(body.book);
    if (book.id !== id) throw new Error('路径书籍 ID 与请求体不一致');
    await withTransaction((client) => upsertBook(client, book, body.saveChapterContent !== false));
    return noContent();
  }
  if (request.method === 'PATCH') {
    const lastEdited = parseDate((await parseJson(request)).lastEdited, 'lastEdited');
    const result = await getPool().query(
      `UPDATE books
       SET book_data = jsonb_set(book_data, '{lastEdited}', to_jsonb($2::text), true),
           last_edited_at = $2::timestamptz,
           updated_at = NOW()
       WHERE id = $1`,
      [id, lastEdited.toISOString()],
    );
    if ((result.rowCount ?? 0) === 0) return response({ error: '书籍不存在' }, 404);
    return noContent();
  }
  if (request.method === 'DELETE') {
    await getPool().query('DELETE FROM books WHERE id = $1', [id]);
    return noContent();
  }
  return undefined;
}

async function handleBatchChapterContents(
  request: Request,
  pathname: string,
): Promise<Response | undefined> {
  if (pathname !== '/api/chapter-contents/batch') return undefined;
  const ids = parseIds((await parseJson(request)).ids);
  if (request.method === 'POST') {
    const result = await getPool().query<{ chapter_id: string; content: Paragraph[] }>(
      'SELECT chapter_id, content FROM chapter_contents WHERE chapter_id = ANY($1::text[])',
      [ids],
    );
    return response(Object.fromEntries(result.rows.map((row) => [row.chapter_id, row.content])));
  }
  if (request.method === 'DELETE') {
    await getPool().query('DELETE FROM chapter_contents WHERE chapter_id = ANY($1::text[])', [ids]);
    return noContent();
  }
  return undefined;
}

async function handleBulkChapterContentUpsert(
  request: Request,
  pathname: string,
): Promise<Response | undefined> {
  if (request.method !== 'PUT' || pathname !== '/api/chapter-contents/bulk') return undefined;
  const items = parseChapterContentItems((await parseJson(request)).items);
  const changedItems: typeof items = [];
  await withTransaction(async (client) => {
    for (const item of items) {
      if (await upsertChapterContent(client, item.chapterId, item.bookId, item.content)) {
        changedItems.push(item);
      }
    }
  });
  for (const item of changedItems) {
    void prepareLearningChapter(item.bookId, item.chapterId).catch((error) =>
      console.error('[learning-prepare]', error),
    );
  }
  return noContent();
}

async function handleChapterCollection(
  request: Request,
  pathname: string,
): Promise<Response | undefined> {
  if (request.method !== 'DELETE' || pathname !== '/api/chapter-contents') return undefined;
  await getPool().query('DELETE FROM chapter_contents');
  return noContent();
}

async function handleChapterItem(
  request: Request,
  pathname: string,
): Promise<Response | undefined> {
  const id = matchResourceId(pathname, /^\/api\/chapter-contents\/([^/]+)$/);
  if (id === undefined) return undefined;
  if (request.method === 'GET') {
    const result = await getPool().query<{ content: Paragraph[] }>(
      'SELECT content FROM chapter_contents WHERE chapter_id = $1',
      [id],
    );
    return response(result.rows[0]?.content);
  }
  if (request.method === 'PUT') {
    const body = await parseJson(request);
    const bookId = requireString(body.bookId, 'bookId');
    if (!Array.isArray(body.content)) throw new Error('content 必须是段落数组');
    const changed = await upsertChapterContent(getPool(), id, bookId, body.content as Paragraph[]);
    if (changed) {
      void prepareLearningChapter(bookId, id).catch((error) =>
        console.error('[learning-prepare]', error),
      );
    }
    return noContent();
  }
  if (request.method === 'DELETE') {
    await getPool().query('DELETE FROM chapter_contents WHERE chapter_id = $1', [id]);
    return noContent();
  }
  return undefined;
}

const routeHandlers = [
  handleHealth,
  handleBookCollection,
  handleBulkBooks,
  handleBookItem,
  handleBulkChapterContentUpsert,
  handleBatchChapterContents,
  handleChapterCollection,
  handleChapterItem,
];

export async function handleLibraryRequest(request: Request): Promise<Response> {
  const pathname = new URL(request.url).pathname;
  const learningResponse = await handleLearningApiRequest(request);
  if (learningResponse) return learningResponse;
  const practiceResponse = await handlePracticeApiRequest(request);
  if (practiceResponse) return practiceResponse;
  for (const routeHandler of routeHandlers) {
    const result = await routeHandler(request, pathname);
    if (result) return result;
  }
  return response({ error: '接口不存在' }, 404);
}

export function libraryApiErrorResponse(error: unknown): Response {
  console.error('[library-api]', error);
  const code = (error as { code?: string }).code;
  const message = error instanceof Error ? error.message : '未知错误';
  return response({ error: message }, code === '23503' ? 409 : 400);
}
