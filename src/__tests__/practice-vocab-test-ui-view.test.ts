import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import PracticeVocabTestView from 'src/pages/practice-page/views/PracticeVocabTestView.vue';
import { vocabTestRunKey } from 'src/pages/practice-session/vocab-test/vocab-test-run';
import type { VocabTest, VocabTestKind } from 'src/models/practice-plan';
import { ApiError } from 'src/services/api-client';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { acquireRun, hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { toLocalDate } from 'src/utils/practice-dates';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const listTests = vi.mocked(PracticePlanApi.listVocabTests);
const startTest = vi.mocked(PracticePlanApi.startVocabTest);

const ANSWERS_KEY = 'happyenglish-practice-vocab-test-answers';

function finishedTest(overrides: Partial<VocabTest> = {}): VocabTest {
  return {
    id: 1,
    kind: 'reading',
    localDate: '2026-11-20',
    startedAt: '2026-11-20T08:00:00.000Z',
    finishedAt: '2026-11-20T08:12:00.000Z',
    questionCount: 60,
    correctCount: 24,
    estimatedSize: 8000,
    bands: [],
    ...overrides,
  };
}

function unfinishedTest(id: number, kind: VocabTestKind, localDate: string): VocabTest {
  return {
    id,
    kind,
    localDate,
    startedAt: `${localDate}T09:00:00.000Z`,
    questionCount: 60,
    correctCount: 0,
    bands: [],
  };
}

/** Answers like the server: `unfinished` lists, `kind` filters the finished tests. */
function serveLists(finished: VocabTest[], unfinished: VocabTest[] = []): void {
  listTests.mockImplementation((query) => {
    if (query?.unfinished) return Promise.resolve({ tests: unfinished });
    const kind = query?.kind;
    return Promise.resolve({
      tests: kind ? finished.filter((test) => test.kind === kind) : finished,
    });
  });
}

/** The calendar day as the view formats it in en-US. */
function day(localDate: string): string {
  const [year, month, date] = localDate.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(
    new Date(year ?? 0, (month ?? 1) - 1, date ?? 1),
  );
}

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

const ViewWithConfirm = defineComponent({
  name: 'VocabTestViewHost',
  setup: () => () => [h(PracticeVocabTestView), h(ConfirmDialog, { group: 'practice' })],
});

function mount(locale?: string, component = PracticeVocabTestView): MountedPractice {
  const result = mountPractice(component, {
    route: { path: '/practice/vocab-test' },
    ...(locale ? { locale } : {}),
  });
  mounted.push(result);
  return result;
}

const cards = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('.vocab-test-kind')];
const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';
const buttonNamed = (root: Element, label: string): HTMLButtonElement | undefined =>
  [...root.querySelectorAll('button')].find((button) => text(button) === label);

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  document.body.innerHTML = '';
  await flushPromises();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeVocabTestView', () => {
  it('loads both lists, then shows each kind with its latest estimate and the history', async () => {
    serveLists([
      finishedTest({ id: 3, kind: 'reading', estimatedSize: 8000, localDate: '2026-11-20' }),
      finishedTest({ id: 2, kind: 'listening', estimatedSize: 5200, correctCount: 15 }),
      finishedTest({ id: 1, kind: 'reading', estimatedSize: 7000, localDate: '2026-11-02' }),
    ]);
    const { host } = mount();
    expect(text(host.querySelector('[role="status"]'))).toBe('Loading…');
    await flushPromises();

    expect(listTests).toHaveBeenCalledTimes(4);
    expect(listTests).toHaveBeenCalledWith();
    expect(listTests).toHaveBeenCalledWith({ unfinished: true });
    expect(listTests).toHaveBeenCalledWith({ kind: 'listening' });
    expect(listTests).toHaveBeenCalledWith({ kind: 'reading' });
    const [listening, reading] = cards(host);
    expect(text(listening?.querySelector('h2'))).toBe('Listening vocabulary');
    expect(text(listening?.querySelector('.vocab-test-kind__value'))).toBe('5,200 words');
    expect(text(reading?.querySelector('h2'))).toBe('Reading vocabulary');
    expect(text(reading?.querySelector('.vocab-test-kind__value'))).toBe('8,000 words');
    expect(text(reading?.querySelector('.vocab-test-kind__date'))).toBe(
      `Tested on ${day('2026-11-20')}`,
    );
    expect(host.textContent).toContain('How the estimate works');
    expect(host.textContent).toContain(
      'The test covers the 20,000 most frequent English words in 20 bands of 1,000 words each.',
    );

    const rows = [...host.querySelectorAll('.vocab-test-history__row')];
    expect(rows).toHaveLength(3);
    expect(text(rows[0]?.querySelector('.vocab-test-history__date'))).toBe(day('2026-11-20'));
    expect(text(rows[0]?.querySelector('.vocab-test-history__kind'))).toBe('Reading vocabulary');
    expect(text(rows[1]?.querySelector('.vocab-test-history__estimate'))).toBe('5,200 words');
    expect(text(rows[1]?.querySelector('.vocab-test-history__score'))).toBe('15 / 60 correct');
  });

  it('takes the latest estimate of each kind from its own list, not only from the history', async () => {
    // Twenty reading tests fill the history; the listening test is older than all of them.
    const reading = Array.from({ length: 20 }, (_, index) =>
      finishedTest({ id: 100 - index, kind: 'reading', estimatedSize: 9000 }),
    );
    const listening = finishedTest({ id: 5, kind: 'listening', estimatedSize: 4300 });
    listTests.mockImplementation((query) => {
      if (query?.unfinished) return Promise.resolve({ tests: [] });
      if (query?.kind === 'listening') return Promise.resolve({ tests: [listening] });
      return Promise.resolve({ tests: reading });
    });
    const { host } = mount();
    await flushPromises();

    const [listeningCard, readingCard] = cards(host);
    expect(text(listeningCard?.querySelector('.vocab-test-kind__value'))).toBe('4,300 words');
    expect(text(readingCard?.querySelector('.vocab-test-kind__value'))).toBe('9,000 words');
    expect(host.querySelectorAll('.vocab-test-history__row')).toHaveLength(20);
  });

  it('says when a kind has no result and when there is no history yet', async () => {
    serveLists([]);
    const { host } = mount();
    await flushPromises();

    for (const card of cards(host)) {
      expect(text(card.querySelector('.vocab-test-kind__none'))).toBe('Not tested yet');
      expect(buttonNamed(card, 'Start test')).toBeDefined();
      expect(buttonNamed(card, 'Resume')).toBeUndefined();
    }
    expect(host.querySelector('.vocab-test-history')).toBeNull();
    expect(host.textContent).toContain('No finished tests yet. Your results will appear here.');
  });

  it('starts a test of the chosen kind for today and opens it', async () => {
    serveLists([]);
    startTest.mockResolvedValue({
      test: unfinishedTest(42, 'listening', toLocalDate()),
      questions: [],
    });
    const { host, push } = mount();
    await flushPromises();

    const listening = cards(host)[0];
    buttonNamed(listening as HTMLElement, 'Start test')?.click();
    await flushPromises();

    expect(startTest).toHaveBeenCalledOnce();
    expect(startTest).toHaveBeenCalledWith({ kind: 'listening', localDate: toLocalDate() });
    expect(push).toHaveBeenCalledWith('/practice/session/vocab-test?test=42');
  });

  it('shows a failed start on its card and stays on the page', async () => {
    serveLists([]);
    startTest.mockRejectedValue(new ApiError('词典为空', 409, 'dictionary_empty'));
    const { host, push } = mount();
    await flushPromises();

    const reading = cards(host)[1] as HTMLElement;
    buttonNamed(reading, 'Start test')?.click();
    await flushPromises();

    expect(startTest).toHaveBeenCalledWith({ kind: 'reading', localDate: toLocalDate() });
    expect(text(reading.querySelector('[role="alert"]'))).toBe(
      'The dictionary is empty. Import the dictionary first, then try again.',
    );
    expect(cards(host)[0]?.querySelector('[role="alert"]')).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it('offers to resume the newest unfinished test with the answers saved so far', async () => {
    serveLists(
      [],
      [unfinishedTest(9, 'listening', '2026-11-25'), unfinishedTest(4, 'listening', '2026-11-01')],
    );
    localStorage.setItem(ANSWERS_KEY, JSON.stringify({ 9: { 1: 0, 2: null, 3: 2 } }));
    const { host, push } = mount();
    await flushPromises();

    const [listening, reading] = cards(host) as [HTMLElement, HTMLElement];
    expect(text(listening.querySelector('.vocab-test-kind__unfinished'))).toContain(
      `Unfinished test from ${day('2026-11-25')}`,
    );
    expect(text(listening.querySelector('.vocab-test-kind__unfinished'))).toContain(
      '3 of 60 answered',
    );
    // No new test while one is unfinished: it would stay unfinished for good.
    expect(buttonNamed(listening, 'Start test')).toBeUndefined();
    expect(buttonNamed(listening, 'Restart')).toBeDefined();
    expect(reading.querySelector('.vocab-test-kind__unfinished')).toBeNull();

    buttonNamed(listening, 'Resume')?.click();
    await flushPromises();
    expect(push).toHaveBeenCalledWith('/practice/session/vocab-test?test=9');
    expect(startTest).not.toHaveBeenCalled();
  });

  it('starts the unfinished test over after asking, clearing its answers', async () => {
    serveLists([], [unfinishedTest(9, 'listening', '2026-11-25')]);
    localStorage.setItem(ANSWERS_KEY, JSON.stringify({ 9: { 1: 0, 2: 1 }, 4: { 1: 2 } }));
    // A run left behind for the test must not bring the old answers back.
    acquireRun(vocabTestRunKey(9), () => ({ dispose: () => undefined }));
    const { host, push } = mount(undefined, ViewWithConfirm);
    await flushPromises();

    buttonNamed(cards(host)[0] as HTMLElement, 'Restart')?.click();
    await flushPromises();
    const dialog = document.body.querySelector<HTMLElement>('.p-confirmdialog');
    expect(dialog?.textContent).toContain('Start the test over?');
    expect(dialog?.textContent).toContain(
      '2 of 60 questions are answered. Starting over clears these answers',
    );
    expect(push).not.toHaveBeenCalled();
    dialog?.querySelector<HTMLButtonElement>('.p-confirmdialog-accept-button')?.click();
    await flushPromises();

    expect(JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? '{}')).toEqual({ 4: { 1: 2 } });
    expect(hasRun(vocabTestRunKey(9))).toBe(false);
    expect(push).toHaveBeenCalledWith('/practice/session/vocab-test?test=9');
    expect(startTest).not.toHaveBeenCalled();
    releaseRun(vocabTestRunKey(9));
  });

  it('offers only to resume an unfinished test without saved answers', async () => {
    serveLists([], [unfinishedTest(9, 'reading', '2026-11-25')]);
    const { host } = mount();
    await flushPromises();

    const reading = cards(host)[1] as HTMLElement;
    expect(buttonNamed(reading, 'Resume')).toBeDefined();
    expect(buttonNamed(reading, 'Restart')).toBeUndefined();
    expect(buttonNamed(reading, 'Start test')).toBeUndefined();
    expect(buttonNamed(cards(host)[0] as HTMLElement, 'Start test')).toBeDefined();
  });

  it('opens the result of a finished test from the history', async () => {
    serveLists([finishedTest({ id: 12 }), finishedTest({ id: 11 })]);
    const { host, push } = mount();
    await flushPromises();

    host.querySelectorAll<HTMLButtonElement>('.vocab-test-history__row')[1]?.click();
    await flushPromises();
    expect(push).toHaveBeenCalledWith('/practice/session/vocab-test?test=11');
  });

  it('shows a failed load as an error, never as empty, and retries', async () => {
    listTests.mockRejectedValue(new ApiError('', 0, 'network'));
    const { host } = mount();
    await flushPromises();

    expect(text(host.querySelector('[role="alert"] p'))).toBe(
      'Cannot reach the server. Make sure the HappyEnglish API is running, then try again.',
    );
    expect(host.querySelector('.vocab-test-kind')).toBeNull();
    expect(host.textContent).not.toContain('No finished tests yet');

    serveLists([finishedTest()]);
    buttonNamed(host, 'Retry')?.click();
    await flushPromises();
    expect(cards(host)).toHaveLength(2);
    expect(listTests).toHaveBeenCalledTimes(8);
  });

  it('renders in another UI language', async () => {
    serveLists([finishedTest({ estimatedSize: 12000 })]);
    const { host } = mount('zh-CN');
    await flushPromises();

    expect(text(cards(host)[0]?.querySelector('h2'))).toBe('听力词汇量');
    expect(text(cards(host)[1]?.querySelector('.vocab-test-kind__value'))).toBe('12,000 词');
    expect(host.textContent).toContain('估算方法');
  });
});
