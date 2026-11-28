import { json, readJsonObject } from '../../http-helpers';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';
import {
  parseFinishAnswers,
  parseListQuery,
  parseStartInput,
  testIdParam,
} from '../vocab-test/vocab-test-input';
import {
  finishVocabTest,
  getVocabTestRun,
  listVocabTests,
  startVocabTest,
} from '../vocab-test/vocab-test-service';

async function startTest({ request }: PracticeRouteContext): Promise<Response> {
  const input = parseStartInput(await readJsonObject(request));
  return json(await startVocabTest(input), 201);
}

async function listTests({ url }: PracticeRouteContext): Promise<Response> {
  return json({ tests: await listVocabTests(parseListQuery(url)) });
}

async function getTest({ params }: PracticeRouteContext): Promise<Response> {
  return json(await getVocabTestRun(testIdParam(params)));
}

async function finishTest({ request, params }: PracticeRouteContext): Promise<Response> {
  const id = testIdParam(params);
  const answers = parseFinishAnswers(await readJsonObject(request));
  return json(await finishVocabTest(id, answers));
}

// 词汇量测试：/api/practice/vocab-tests…
export const testsRoutes: PracticeRoute[] = [
  { method: 'POST', pattern: /^\/api\/practice\/vocab-tests$/, handle: startTest },
  { method: 'GET', pattern: /^\/api\/practice\/vocab-tests$/, handle: listTests },
  { method: 'GET', pattern: /^\/api\/practice\/vocab-tests\/(\d+)$/, handle: getTest },
  { method: 'POST', pattern: /^\/api\/practice\/vocab-tests\/(\d+)\/finish$/, handle: finishTest },
];
