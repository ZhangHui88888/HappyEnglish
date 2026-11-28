import { json, noContent, readJsonObject, requiredInt } from '../../http-helpers';
import { parseBookInput, parseBookPatch, parseRechapterInput } from '../books/book-input';
import {
  deleteBook,
  loadBookSource,
  loadChapterWords,
  patchBook,
  rechapterBook,
} from '../books/book-service';
import { listBookSummaries, loadBookDetail } from '../books/book-summaries';
import { ensureBuiltinBooks } from '../books/builtin-books';
import { saveCustomBook } from '../books/custom-books';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';

const BOOKS = /^\/api\/practice\/books$/;
const BOOK = /^\/api\/practice\/books\/(\d+)$/;
const RECHAPTER = /^\/api\/practice\/books\/(\d+)\/rechapter$/;
const CHAPTER_WORDS = /^\/api\/practice\/books\/(\d+)\/chapters\/(\d+)\/words$/;
const SOURCE = /^\/api\/practice\/books\/(\d+)\/source$/;

function bookIdOf({ params }: PracticeRouteContext): number {
  return requiredInt(params[0], 'bookId');
}

async function listBooks(): Promise<Response> {
  await ensureBuiltinBooks();
  return json({ books: await listBookSummaries() });
}

async function createBook({ request }: PracticeRouteContext): Promise<Response> {
  const input = parseBookInput(await readJsonObject(request));
  return json(await saveCustomBook(input), 201);
}

async function getBook(context: PracticeRouteContext): Promise<Response> {
  return json({ book: await loadBookDetail(bookIdOf(context)) });
}

async function replaceBook(context: PracticeRouteContext): Promise<Response> {
  const input = parseBookInput(await readJsonObject(context.request));
  return json(await saveCustomBook(input, bookIdOf(context)));
}

async function updateBook(context: PracticeRouteContext): Promise<Response> {
  const patch = parseBookPatch(await readJsonObject(context.request));
  return json({ book: await patchBook(bookIdOf(context), patch) });
}

async function removeBook(context: PracticeRouteContext): Promise<Response> {
  await deleteBook(bookIdOf(context));
  return noContent();
}

async function rechapter(context: PracticeRouteContext): Promise<Response> {
  const input = parseRechapterInput(await readJsonObject(context.request));
  return json({ book: await rechapterBook(bookIdOf(context), input) });
}

async function chapterWords(context: PracticeRouteContext): Promise<Response> {
  const chapterId = requiredInt(context.params[1], 'chapterId');
  const options = context.url.searchParams.get('options');
  const withOptions = options === '1' || options === 'true';
  return json(await loadChapterWords(bookIdOf(context), chapterId, withOptions));
}

async function bookSource(context: PracticeRouteContext): Promise<Response> {
  return json({ input: await loadBookSource(bookIdOf(context)) });
}

// 词书：/api/practice/books…
export const booksRoutes: PracticeRoute[] = [
  { method: 'GET', pattern: BOOKS, handle: listBooks },
  { method: 'POST', pattern: BOOKS, handle: createBook },
  { method: 'GET', pattern: BOOK, handle: getBook },
  { method: 'PUT', pattern: BOOK, handle: replaceBook },
  { method: 'PATCH', pattern: BOOK, handle: updateBook },
  { method: 'DELETE', pattern: BOOK, handle: removeBook },
  { method: 'POST', pattern: RECHAPTER, handle: rechapter },
  { method: 'GET', pattern: CHAPTER_WORDS, handle: chapterWords },
  { method: 'GET', pattern: SOURCE, handle: bookSource },
];
