import { afterEach, describe, expect, it, vi } from 'vitest';
import { LearningApi } from 'src/services/learning-api';
import { PracticeApi, practiceSpeechUrl } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';

/** name, call, expected method, expected URL, expected JSON body (omitted = no body). */
type ApiCase = [
  name: string,
  call: () => Promise<unknown>,
  method: string,
  url: string,
  body?: unknown,
];

const P = '/api/practice';
const bookInput = { title: 'Mine', wordsPerChapter: 30, chapters: [{ text: 'apple\nriver' }] };
const attempt = {
  clientId: 'c-1',
  wordKey: 'apple',
  mode: 'dictation' as const,
  isCorrect: true,
  isFirstTry: true,
};
const taskInput = {
  title: 'Chapter 1',
  taskType: 'vocabulary' as const,
  startDate: '2026-11-27',
  repeatRule: 'once' as const,
};
const storyInput = {
  title: 'A story',
  words: ['apple'],
  sentences: [{ en: 'An apple.', zh: '一个苹果。' }],
  modelName: 'test-model',
};

const practiceCases: ApiCase[] = [
  ['listBooks', () => PracticeApi.listBooks(), 'GET', `${P}/books`],
  ['createBook', () => PracticeApi.createBook(bookInput), 'POST', `${P}/books`, bookInput],
  ['getBook', () => PracticeApi.getBook(7), 'GET', `${P}/books/7`],
  ['updateBook', () => PracticeApi.updateBook(7, bookInput), 'PUT', `${P}/books/7`, bookInput],
  [
    'patchBook',
    () => PracticeApi.patchBook(7, { inLibrary: true }),
    'PATCH',
    `${P}/books/7`,
    { inLibrary: true },
  ],
  ['deleteBook', () => PracticeApi.deleteBook(7), 'DELETE', `${P}/books/7`],
  [
    'rechapterBook',
    () => PracticeApi.rechapterBook(7, { wordsPerChapter: 100, wordOrder: 'alphabet' }),
    'POST',
    `${P}/books/7/rechapter`,
    { wordsPerChapter: 100, wordOrder: 'alphabet' },
  ],
  [
    'getChapterWords',
    () => PracticeApi.getChapterWords(7, 70),
    'GET',
    `${P}/books/7/chapters/70/words`,
  ],
  [
    'getChapterWords',
    () => PracticeApi.getChapterWords(7, 70, { withOptions: true }),
    'GET',
    `${P}/books/7/chapters/70/words?options=1`,
  ],
  ['getBookSource', () => PracticeApi.getBookSource(7), 'GET', `${P}/books/7/source`],
  [
    'startSession',
    () => PracticeApi.startSession({ kind: 'review', mode: 'dictation', localDate: '2026-11-27' }),
    'POST',
    `${P}/sessions`,
    { kind: 'review', mode: 'dictation', localDate: '2026-11-27' },
  ],
  ['getSession', () => PracticeApi.getSession(5), 'GET', `${P}/sessions/5`],
  [
    'postAttempts',
    () => PracticeApi.postAttempts(5, { localDate: '2026-11-27', attempts: [attempt] }),
    'POST',
    `${P}/sessions/5/attempts`,
    { localDate: '2026-11-27', attempts: [attempt] },
  ],
  [
    'patchSession',
    () => PracticeApi.patchSession(5, { localDate: '2026-11-27', activeMsDelta: 4000 }),
    'PATCH',
    `${P}/sessions/5`,
    { localDate: '2026-11-27', activeMsDelta: 4000 },
  ],
  ['listSessions', () => PracticeApi.listSessions(), 'GET', `${P}/sessions`],
  [
    'listSessions',
    () => PracticeApi.listSessions({ kind: 'typing', limit: 8 }),
    'GET',
    `${P}/sessions?kind=typing&limit=8`,
  ],
  [
    'startActivitySession',
    () =>
      PracticeApi.startActivitySession({
        kind: 'drill',
        mode: 'numbers',
        title: 'Numbers',
        localDate: '2026-11-27',
      }),
    'POST',
    `${P}/activity-sessions`,
    { kind: 'drill', mode: 'numbers', title: 'Numbers', localDate: '2026-11-27' },
  ],
  ['listErrorWords', () => PracticeApi.listErrorWords(), 'GET', `${P}/words/errors`],
  [
    'listErrorWords',
    () => PracticeApi.listErrorWords({ q: 'app le', bookId: 7, sample: 100 }),
    'GET',
    `${P}/words/errors?q=app%20le&bookId=7&sample=100`,
  ],
  [
    'removeErrorWords',
    () => PracticeApi.removeErrorWords(['apple', 'river']),
    'POST',
    `${P}/words/errors/remove`,
    { wordKeys: ['apple', 'river'] },
  ],
  [
    'listFavorites',
    () => PracticeApi.listFavorites({ page: 2, pageSize: 20 }),
    'GET',
    `${P}/words/favorites?page=2&pageSize=20`,
  ],
  [
    'setFavorite',
    () => PracticeApi.setFavorite({ entryId: 42, favorite: true }),
    'PUT',
    `${P}/words/favorite`,
    { entryId: 42, favorite: true },
  ],
  [
    'listMastery',
    () => PracticeApi.listMastery('familiar', { q: 'a' }),
    'GET',
    `${P}/words/mastery?level=familiar&q=a`,
  ],
  [
    'setMastery',
    () => PracticeApi.setMastery({ wordKey: 'apple', mastered: true }),
    'PUT',
    `${P}/words/mastery`,
    { wordKey: 'apple', mastered: true },
  ],
  [
    'bulkSetMastery',
    () => PracticeApi.bulkSetMastery({ chapterId: 70, mastered: true }),
    'POST',
    `${P}/words/mastery/bulk`,
    { chapterId: 70, mastered: true },
  ],
  [
    'getMasteredEntryIds',
    () => PracticeApi.getMasteredEntryIds(),
    'GET',
    `${P}/words/mastered-entry-ids`,
  ],
  [
    'importMasteredEntryIds',
    () => PracticeApi.importMasteredEntryIds([1, 2]),
    'POST',
    `${P}/words/mastered-entry-ids/import`,
    { entryIds: [1, 2] },
  ],
  [
    'getWordStates',
    () => PracticeApi.getWordStates(['apple', 'give up', "o'clock"]),
    'GET',
    `${P}/words/states?keys=apple%2Cgive%20up%2Co'clock`,
  ],
  [
    'getReviewSummary',
    () => PracticeApi.getReviewSummary({ localDate: '2026-11-27', dailyLimit: 100 }),
    'GET',
    `${P}/review/summary?localDate=2026-11-27&dailyLimit=100`,
  ],
  // Body-less actions send `{}`: the API accepts only JSON POSTs (no cross-site form posts).
  ['clearReview', () => PracticeApi.clearReview(), 'POST', `${P}/review/clear`, {}],
  [
    'harvestExamples',
    () => PracticeApi.harvestExamples(['apple']),
    'POST',
    `${P}/examples/harvest`,
    { wordKeys: ['apple'] },
  ],
  [
    'saveExamples',
    () =>
      PracticeApi.saveExamples([{ wordKey: 'apple', en: 'An apple.', zh: '苹果。', source: 'ai' }]),
    'PUT',
    `${P}/examples`,
    { examples: [{ wordKey: 'apple', en: 'An apple.', zh: '苹果。', source: 'ai' }] },
  ],
  [
    'listMissingExamples',
    () => PracticeApi.listMissingExamples(70),
    'GET',
    `${P}/examples/missing?chapterId=70`,
  ],
  [
    'getStats',
    () => PracticeApi.getStats({ localDate: '2026-11-27', days: 30 }),
    'GET',
    `${P}/stats/overview?localDate=2026-11-27&days=30`,
  ],
];

const L = `${P}/listening`;
const listeningCases: ApiCase[] = [
  ['listMaterials', () => PracticeListeningApi.listMaterials(), 'GET', `${L}/materials`],
  [
    'listMaterials',
    () => PracticeListeningApi.listMaterials('story'),
    'GET',
    `${L}/materials?source=story`,
  ],
  [
    'createMaterial',
    () => PracticeListeningApi.createMaterial({ title: 'Talk', text: 'Hello there.' }),
    'POST',
    `${L}/materials`,
    { title: 'Talk', text: 'Hello there.' },
  ],
  [
    'listCandidateBooks',
    () => PracticeListeningApi.listCandidateBooks(),
    'GET',
    `${L}/chapter-candidates`,
  ],
  [
    'listChapterCandidates',
    () => PracticeListeningApi.listChapterCandidates('book 1'),
    'GET',
    `${L}/chapter-candidates?bookId=book%201`,
  ],
  [
    'importChapter',
    () => PracticeListeningApi.importChapter({ bookId: 'b1', chapterId: 'c1', replace: true }),
    'POST',
    `${L}/materials/from-chapter`,
    { bookId: 'b1', chapterId: 'c1', replace: true },
  ],
  ['getMaterial', () => PracticeListeningApi.getMaterial(3), 'GET', `${L}/materials/3`],
  [
    'renameMaterial',
    () => PracticeListeningApi.renameMaterial(3, 'New title'),
    'PATCH',
    `${L}/materials/3`,
    { title: 'New title' },
  ],
  ['deleteMaterial', () => PracticeListeningApi.deleteMaterial(3), 'DELETE', `${L}/materials/3`],
  [
    'rateSentence',
    () => PracticeListeningApi.rateSentence(31, 'fuzzy'),
    'PUT',
    `${L}/sentences/31/rating`,
    { rating: 'fuzzy' },
  ],
  [
    'dictateSentence',
    () => PracticeListeningApi.dictateSentence(31, { input: 'hello', localDate: '2026-11-27' }),
    'PUT',
    `${L}/sentences/31/dictation`,
    { input: 'hello', localDate: '2026-11-27' },
  ],
  [
    'listSentenceErrors',
    () => PracticeListeningApi.listSentenceErrors({ page: 2 }),
    'GET',
    `${L}/errors?page=2`,
  ],
  [
    'removeSentenceErrors',
    () => PracticeListeningApi.removeSentenceErrors([31, 32]),
    'POST',
    `${L}/errors/remove`,
    { sentenceIds: [31, 32] },
  ],
  [
    'storeActivityOnUnload',
    () =>
      PracticeListeningApi.storeActivityOnUnload({
        kind: 'listening',
        mode: 'marking',
        title: 'Chapter 1',
        localDate: '2026-11-27',
        materialId: 7,
      }),
    'POST',
    `${P}/activity-sessions`,
    {
      kind: 'listening',
      mode: 'marking',
      title: 'Chapter 1',
      localDate: '2026-11-27',
      materialId: 7,
    },
  ],
];

const planCases: ApiCase[] = [
  [
    'getPlanRange',
    () => PracticePlanApi.getPlanRange('2026-11-01', '2026-11-30'),
    'GET',
    `${P}/plan/tasks?from=2026-11-01&to=2026-11-30`,
  ],
  ['listTemplates', () => PracticePlanApi.listTemplates(), 'GET', `${P}/plan/templates`],
  ['createTask', () => PracticePlanApi.createTask(taskInput), 'POST', `${P}/plan/tasks`, taskInput],
  [
    'updateTask',
    () => PracticePlanApi.updateTask(9, taskInput),
    'PUT',
    `${P}/plan/tasks/9`,
    taskInput,
  ],
  ['deleteTask', () => PracticePlanApi.deleteTask(9), 'DELETE', `${P}/plan/tasks/9`],
  [
    'setCompletion',
    () => PracticePlanApi.setCompletion(9, '2026-11-27', true),
    'PUT',
    `${P}/plan/tasks/9/completion`,
    { date: '2026-11-27', completed: true },
  ],
  [
    'generatePlan',
    () => PracticePlanApi.generatePlan({ bookId: 7, startDate: '2026-11-27', title: 'IELTS' }),
    'POST',
    `${P}/plan/generate`,
    { bookId: 7, startDate: '2026-11-27', title: 'IELTS' },
  ],
  [
    'deleteGeneratedPlan',
    () => PracticePlanApi.deleteGeneratedPlan('plan/1'),
    'DELETE',
    `${P}/plan/generated/plan%2F1`,
  ],
  [
    'startVocabTest',
    () => PracticePlanApi.startVocabTest({ kind: 'reading', localDate: '2026-11-27' }),
    'POST',
    `${P}/vocab-tests`,
    { kind: 'reading', localDate: '2026-11-27' },
  ],
  ['getVocabTest', () => PracticePlanApi.getVocabTest(4), 'GET', `${P}/vocab-tests/4`],
  [
    'finishVocabTest',
    () => PracticePlanApi.finishVocabTest(4, [{ questionId: 1, optionIndex: null }]),
    'POST',
    `${P}/vocab-tests/4/finish`,
    { answers: [{ questionId: 1, optionIndex: null }] },
  ],
  ['listVocabTests', () => PracticePlanApi.listVocabTests(), 'GET', `${P}/vocab-tests`],
  [
    'listVocabTests',
    () => PracticePlanApi.listVocabTests({ limit: 5, unfinished: true }),
    'GET',
    `${P}/vocab-tests?limit=5&unfinished=1`,
  ],
  [
    'listVocabTests',
    () => PracticePlanApi.listVocabTests({ kind: 'reading' }),
    'GET',
    `${P}/vocab-tests?kind=reading`,
  ],
  [
    'createStory',
    () => PracticePlanApi.createStory(storyInput),
    'POST',
    `${P}/stories`,
    storyInput,
  ],
  ['listStories', () => PracticePlanApi.listStories(), 'GET', `${P}/stories`],
  ['getStory', () => PracticePlanApi.getStory(2), 'GET', `${P}/stories/2`],
  [
    'rebuildStoryMaterial',
    () => PracticePlanApi.rebuildStoryMaterial(2),
    'POST',
    `${P}/stories/2/material`,
    {},
  ],
  ['deleteStory', () => PracticePlanApi.deleteStory(2), 'DELETE', `${P}/stories/2`],
];

const namesOf = (cases: ApiCase[]): string[] => [...new Set(cases.map(([name]) => name))].sort();
const describeCases = (cases: ApiCase[]) =>
  cases.map(([name, call, method, url, body]) => ({ name, call, method, url, body }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each([
  ['PracticeApi', practiceCases],
  ['PracticeListeningApi', listeningCases],
  ['PracticePlanApi', planCases],
])('%s requests', (_api, cases) => {
  it.each(describeCases(cases))('$name → $method $url', async ({ call, method, url, body }) => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response('{"ok":true}', { status: 200 })));

    await expect(call()).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, init] = fetchMock.mock.calls[0]!;
    expect(requestUrl).toBe(url);
    expect(init?.method ?? 'GET').toBe(method);
    expect(typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined).toEqual(
      body,
    );
  });
});

describe('practice API surface', () => {
  it('has exactly the functions of API.md §3, each covered by a request case', () => {
    expect(Object.keys(PracticeApi).sort()).toEqual(namesOf(practiceCases));
    expect(Object.keys(PracticeListeningApi).sort()).toEqual(
      [...namesOf(listeningCases), 'sentenceAudioUrl'].sort(),
    );
    expect(Object.keys(PracticePlanApi).sort()).toEqual(namesOf(planCases));
    expect(namesOf(practiceCases)).toHaveLength(31);
    expect(namesOf(listeningCases)).toHaveLength(13);
    expect(namesOf(planCases)).toHaveLength(17);
  });

  it('stores a run on page unload with a keepalive JSON request', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response('{"session":{}}', { status: 201 })));
    await PracticeListeningApi.storeActivityOnUnload({
      kind: 'listening',
      mode: 'dictation',
      title: 'Chapter 1',
      localDate: '2026-11-27',
    });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.keepalive).toBe(true);
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
  });

  it('resolves to undefined for answers without content', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );

    await expect(PracticeApi.deleteBook(7)).resolves.toBeUndefined();
    await expect(PracticeListeningApi.deleteMaterial(3)).resolves.toBeUndefined();
    await expect(PracticePlanApi.deleteStory(2)).resolves.toBeUndefined();
  });
});

describe('dated queries', () => {
  it('send today as localDate unless the caller gives a date', async () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 27, 23, 30) });
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response('{}', { status: 200 })));

    await PracticeApi.getReviewSummary();
    await PracticeApi.getReviewSummary({ dailyLimit: 60 });
    await PracticeApi.getStats();
    await PracticeApi.getStats({ days: 30, localDate: '2026-01-02' });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/practice/review/summary?localDate=2026-11-27',
      '/api/practice/review/summary?localDate=2026-11-27&dailyLimit=60',
      '/api/practice/stats/overview?localDate=2026-11-27',
      '/api/practice/stats/overview?localDate=2026-01-02&days=30',
    ]);
  });
});

describe('audio URLs', () => {
  it('uses the dictionary pronunciation endpoint for a single word', () => {
    expect(practiceSpeechUrl('apple', 'en-GB')).toBe(
      '/api/dictionary/pronunciation?word=apple&accent=en-GB&v=2',
    );
    expect(practiceSpeechUrl('well-known', 'en-US')).toBe(
      LearningApi.dictionaryPronunciationUrl('well-known', 'en-US'),
    );
  });

  it('uses the practice speech endpoint for anything else', () => {
    expect(practiceSpeechUrl('give up', 'en-US')).toBe(
      '/api/practice/speech?text=give%20up&accent=en-US&v=1',
    );
    expect(practiceSpeechUrl('CO2', 'en-GB')).toBe(
      '/api/practice/speech?text=CO2&accent=en-GB&v=1',
    );
    expect(practiceSpeechUrl('The sun rose at 5:30.', 'en-GB')).toBe(
      '/api/practice/speech?text=The%20sun%20rose%20at%205%3A30.&accent=en-GB&v=1',
    );
  });

  it('gives equal text one URL: trimmed, spaces collapsed, straight apostrophes', () => {
    expect(practiceSpeechUrl('  apple ', 'en-GB')).toBe(practiceSpeechUrl('apple', 'en-GB'));
    expect(practiceSpeechUrl('give \n  up', 'en-GB')).toBe(practiceSpeechUrl('give up', 'en-GB'));
    expect(practiceSpeechUrl('don’t', 'en-GB')).toBe(
      "/api/dictionary/pronunciation?word=don't&accent=en-GB&v=2",
    );
  });

  it('builds the sentence audio URL', () => {
    expect(PracticeListeningApi.sentenceAudioUrl(31, 'en-US')).toBe(
      '/api/practice/listening/sentences/31/audio?accent=en-US&v=1',
    );
  });
});
