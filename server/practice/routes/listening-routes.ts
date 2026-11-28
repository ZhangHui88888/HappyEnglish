import { audioFileResponse } from '../../audio-storage';
import { json, noContent, pageParams, readJsonObject } from '../../http-helpers';
import { listCandidateBooks, listChapterCandidates } from '../listening/chapter-candidates';
import { importChapterMaterial } from '../listening/chapter-import';
import {
  parseAccent,
  parseCandidateBookId,
  parseChapterImport,
  parseCustomMaterial,
  parseDictation,
  parseRating,
  parseSentenceIds,
  parseSourceFilter,
  parseTitle,
  pathId,
} from '../listening/listening-input';
import { createCustomMaterial } from '../listening/listening-service';
import {
  deleteMaterial,
  listMaterials,
  loadMaterialDetail,
  renameMaterial,
} from '../listening/material-queries';
import {
  dictateSentence,
  listSentenceErrors,
  loadSentenceText,
  rateSentence,
  removeSentenceErrors,
} from '../listening/sentence-progress';
import { getSpeechAudioPath } from '../media/speech-service';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';

async function listMaterialsRoute({ url }: PracticeRouteContext): Promise<Response> {
  return json({ materials: await listMaterials(parseSourceFilter(url)) });
}

async function createMaterialRoute({ request }: PracticeRouteContext): Promise<Response> {
  const input = parseCustomMaterial(await readJsonObject(request));
  return json({ material: await createCustomMaterial(input) }, 201);
}

async function chapterCandidatesRoute({ url }: PracticeRouteContext): Promise<Response> {
  const bookId = parseCandidateBookId(url);
  if (bookId === undefined) return json({ books: await listCandidateBooks() });
  return json({ chapters: await listChapterCandidates(bookId) });
}

async function importChapterRoute({ request }: PracticeRouteContext): Promise<Response> {
  return json(await importChapterMaterial(parseChapterImport(await readJsonObject(request))));
}

async function getMaterialRoute({ params }: PracticeRouteContext): Promise<Response> {
  return json({ material: await loadMaterialDetail(pathId(params)) });
}

async function renameMaterialRoute({ request, params }: PracticeRouteContext): Promise<Response> {
  const title = parseTitle(await readJsonObject(request));
  return json({ material: await renameMaterial(pathId(params), title) });
}

async function deleteMaterialRoute({ params }: PracticeRouteContext): Promise<Response> {
  await deleteMaterial(pathId(params));
  return noContent();
}

async function rateSentenceRoute({ request, params }: PracticeRouteContext): Promise<Response> {
  const rating = parseRating(await readJsonObject(request));
  return json({ sentence: await rateSentence(pathId(params), rating) });
}

async function dictateSentenceRoute({ request, params }: PracticeRouteContext): Promise<Response> {
  const input = parseDictation(await readJsonObject(request));
  return json(await dictateSentence(pathId(params), input));
}

async function sentenceAudioRoute({
  request,
  url,
  params,
}: PracticeRouteContext): Promise<Response> {
  const accent = parseAccent(url);
  const text = await loadSentenceText(pathId(params));
  return audioFileResponse(request, await getSpeechAudioPath(text, accent));
}

async function sentenceErrorsRoute({ url }: PracticeRouteContext): Promise<Response> {
  return json(await listSentenceErrors(pageParams(url)));
}

async function removeSentenceErrorsRoute({ request }: PracticeRouteContext): Promise<Response> {
  const ids = parseSentenceIds(await readJsonObject(request));
  return json({ removed: await removeSentenceErrors(ids) });
}

// 精听：/api/practice/listening…（字面路径排在带参数的路径前面）
export const listeningRoutes: PracticeRoute[] = [
  { method: 'GET', pattern: /^\/api\/practice\/listening\/materials$/, handle: listMaterialsRoute },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/listening\/materials$/,
    handle: createMaterialRoute,
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/listening\/chapter-candidates$/,
    handle: chapterCandidatesRoute,
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/listening\/materials\/from-chapter$/,
    handle: importChapterRoute,
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/listening\/materials\/(\d+)$/,
    handle: getMaterialRoute,
  },
  {
    method: 'PATCH',
    pattern: /^\/api\/practice\/listening\/materials\/(\d+)$/,
    handle: renameMaterialRoute,
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/practice\/listening\/materials\/(\d+)$/,
    handle: deleteMaterialRoute,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/practice\/listening\/sentences\/(\d+)\/rating$/,
    handle: rateSentenceRoute,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/practice\/listening\/sentences\/(\d+)\/dictation$/,
    handle: dictateSentenceRoute,
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/listening\/sentences\/(\d+)\/audio$/,
    handle: sentenceAudioRoute,
  },
  { method: 'GET', pattern: /^\/api\/practice\/listening\/errors$/, handle: sentenceErrorsRoute },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/listening\/errors\/remove$/,
    handle: removeSentenceErrorsRoute,
  },
];
