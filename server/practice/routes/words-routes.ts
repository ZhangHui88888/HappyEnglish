import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import { json, pageParams, readJsonObject } from '../../http-helpers';
import { listErrorWords, removeErrorWords } from '../learner/error-words';
import {
  optionalInt,
  readBulkMasteryInput,
  readEntryIds,
  readErrorWordFilter,
  readFavoriteInput,
  readKeyList,
  readMasteryInput,
  readMasteryLevel,
  readReviewQuery,
  readWordKeys,
  searchText,
} from '../learner/learner-input';
import { loadLearnerStates } from '../learner/learner-state';
import { importMasteredEntryIds, listMasteredEntryIds } from '../learner/mastered-entries';
import { clearReview, getReviewSummary } from '../learner/review-summary';
import { listFavorites, listMastery } from '../learner/word-lists';
import { bulkSetMastery, setFavorite, setMastery } from '../learner/word-marks';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';

// 学习记录：/api/practice/words…、/api/practice/review…（API.md §2 Learner words）。
// 每个处理函数先把入参全部校验完，再访问数据库。

async function getErrorWords({ url }: PracticeRouteContext): Promise<Response> {
  const filter = readErrorWordFilter((field) => url.searchParams.get(field));
  const sample = optionalInt(
    url.searchParams.get('sample'),
    'sample',
    1,
    PRACTICE_LIMITS.errorSample,
  );
  return json(await listErrorWords(filter, pageParams(url), sample));
}

async function postRemoveErrorWords({ request }: PracticeRouteContext): Promise<Response> {
  const body = await readJsonObject(request);
  const wordKeys = readWordKeys(body.wordKeys, PRACTICE_LIMITS.selectionWordKeys);
  return json({ removed: await removeErrorWords(wordKeys) });
}

async function getFavorites({ url }: PracticeRouteContext): Promise<Response> {
  return json(await listFavorites(searchText(url.searchParams.get('q')), pageParams(url)));
}

async function putFavorite({ request }: PracticeRouteContext): Promise<Response> {
  const input = readFavoriteInput(await readJsonObject(request));
  return json({ state: await setFavorite(input) });
}

async function getMastery({ url }: PracticeRouteContext): Promise<Response> {
  const level = readMasteryLevel(url.searchParams.get('level'));
  const q = searchText(url.searchParams.get('q'));
  return json(await listMastery(level, q, pageParams(url)));
}

async function putMastery({ request }: PracticeRouteContext): Promise<Response> {
  const { target, mastered } = readMasteryInput(await readJsonObject(request));
  return json({ state: await setMastery(target, mastered) });
}

async function postBulkMastery({ request }: PracticeRouteContext): Promise<Response> {
  const { target, mastered } = readBulkMasteryInput(await readJsonObject(request));
  return json({ updated: await bulkSetMastery(target, mastered) });
}

async function getMasteredEntryIds(): Promise<Response> {
  return json({ entryIds: await listMasteredEntryIds() });
}

async function postImportMasteredEntryIds({ request }: PracticeRouteContext): Promise<Response> {
  const body = await readJsonObject(request);
  return json({ imported: await importMasteredEntryIds(readEntryIds(body.entryIds)) });
}

async function getWordStates({ url }: PracticeRouteContext): Promise<Response> {
  const states = await loadLearnerStates(readKeyList(url.searchParams.get('keys')));
  return json({ states: [...states.values()] });
}

async function getSummary({ url }: PracticeRouteContext): Promise<Response> {
  const { localDate, dailyLimit } = readReviewQuery(url.searchParams);
  return json(await getReviewSummary(localDate, dailyLimit));
}

async function postClearReview(): Promise<Response> {
  return json({ cleared: await clearReview() });
}

export const wordsRoutes: PracticeRoute[] = [
  { method: 'GET', pattern: /^\/api\/practice\/words\/errors$/, handle: getErrorWords },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/words\/errors\/remove$/,
    handle: postRemoveErrorWords,
  },
  { method: 'GET', pattern: /^\/api\/practice\/words\/favorites$/, handle: getFavorites },
  { method: 'PUT', pattern: /^\/api\/practice\/words\/favorite$/, handle: putFavorite },
  { method: 'GET', pattern: /^\/api\/practice\/words\/mastery$/, handle: getMastery },
  { method: 'PUT', pattern: /^\/api\/practice\/words\/mastery$/, handle: putMastery },
  { method: 'POST', pattern: /^\/api\/practice\/words\/mastery\/bulk$/, handle: postBulkMastery },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/words\/mastered-entry-ids$/,
    handle: getMasteredEntryIds,
  },
  {
    method: 'POST',
    pattern: /^\/api\/practice\/words\/mastered-entry-ids\/import$/,
    handle: postImportMasteredEntryIds,
  },
  { method: 'GET', pattern: /^\/api\/practice\/words\/states$/, handle: getWordStates },
  { method: 'GET', pattern: /^\/api\/practice\/review\/summary$/, handle: getSummary },
  { method: 'POST', pattern: /^\/api\/practice\/review\/clear$/, handle: postClearReview },
];
