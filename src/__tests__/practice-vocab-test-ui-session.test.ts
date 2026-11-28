import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import VocabTestSessionView from 'src/pages/practice-session/vocab-test/VocabTestSessionView.vue';
import { vocabTestRunKey } from 'src/pages/practice-session/vocab-test/vocab-test-run';
import type {
  VocabTest,
  VocabTestQuestion,
  VocabTestResult,
  VocabTestRun,
} from 'src/models/practice-plan';
import { ApiError } from 'src/services/api-client';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const getTest = vi.mocked(PracticePlanApi.getVocabTest);
const finishTest = vi.mocked(PracticePlanApi.finishVocabTest);

const TEST_ID = 7;
const ANSWERS_KEY = 'happyenglish-practice-vocab-test-answers';
const HEADWORDS = ['optimism', 'troupe', 'learn'];

function questions(count: number): VocabTestQuestion[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    headword: HEADWORDS[index] ?? `word${index + 1}`,
    options: ['甲', '乙', '丙', '丁'].map((option) => `${option}${index + 1}`),
  }));
}

const baseTest: VocabTest = {
  id: TEST_ID,
  kind: 'reading',
  localDate: '2026-11-28',
  startedAt: '2026-11-28T08:00:00.000Z',
  questionCount: 3,
  correctCount: 0,
  bands: [],
};

const finished: VocabTest = {
  ...baseTest,
  finishedAt: '2026-11-28T08:05:00.000Z',
  correctCount: 1,
  estimatedSize: 1300,
  bands: [
    { band: 2, asked: 1, correct: 0 },
    { band: 1, asked: 2, correct: 1 },
  ],
};

const runOf = (count = 3): VocabTestRun => ({ test: baseTest, questions: questions(count) });

const result: VocabTestResult = {
  test: finished,
  missed: [
    { headword: 'troupe', meaning: '剧团' },
    { headword: 'learn', meaning: '学习' },
  ],
};

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mount(test = String(TEST_ID)): MountedPractice {
  const entry = mountPractice(VocabTestSessionView, {
    route: { path: '/practice/session/vocab-test', query: { test } },
  });
  mounted.push(entry);
  return entry;
}

const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';
const word = (host: HTMLElement) => text(host.querySelector('.vocab-test-session__word'));
const progressLabel = (host: HTMLElement) =>
  text(host.querySelector('.practice-session-shell__progress-label'));
const options = (host: HTMLElement) => [
  ...host.querySelectorAll<HTMLButtonElement>('.vocab-test-question__options button'),
];
const buttonNamed = (host: HTMLElement, label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((button) => text(button) === label);

async function press(key: string, code = key): Promise<void> {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
  await nextTick();
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun(vocabTestRunKey(TEST_ID));
  await flushPromises();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('VocabTestSessionView – questions', () => {
  it('shows one reading question at a time and takes the answers with keys 1–5', async () => {
    getTest.mockResolvedValue(runOf());
    finishTest.mockResolvedValue(result);
    const { host } = mount();
    expect(text(host.querySelector('[role="status"]'))).toBe('Loading…');
    await flushPromises();

    expect(getTest).toHaveBeenCalledWith(TEST_ID);
    expect(text(host.querySelector('h1'))).toBe('Reading vocabulary');
    expect(text(host.querySelector('.vocab-test-question__position'))).toBe('Question 1 of 3');
    expect(word(host)).toBe('optimism');
    expect(options(host).map(text)).toEqual(['1甲1', '2乙1', '3丙1', '4丁1']);
    expect(text(host.querySelector('.vocab-test-question__unknown'))).toBe('5I don’t know');
    expect(progressLabel(host)).toBe('0 / 3');

    await press('2', 'Digit2');
    expect(word(host)).toBe('troupe');
    expect(progressLabel(host)).toBe('1 / 3');
    await press('5', 'Numpad5');
    expect(word(host)).toBe('learn');
    expect(finishTest).not.toHaveBeenCalled();

    options(host)[0]?.click();
    await flushPromises();
    expect(finishTest).toHaveBeenCalledOnce();
    expect(finishTest).toHaveBeenCalledWith(TEST_ID, [
      { questionId: 1, optionIndex: 1 },
      { questionId: 2, optionIndex: null },
      { questionId: 3, optionIndex: 0 },
    ]);
    expect(text(host.querySelector('.vocab-test-result__estimate'))).toBe('1,300 words');
    expect(localStorage.getItem(ANSWERS_KEY)).toBe('{}');
  });

  it('goes back to change an answer, then returns to the first open question', async () => {
    getTest.mockResolvedValue(runOf());
    finishTest.mockResolvedValue(result);
    const { host } = mount();
    await flushPromises();

    const back = () => buttonNamed(host, 'Previous');
    expect(back()?.disabled).toBe(true);
    await press('1', 'Digit1');
    expect(back()?.disabled).toBe(false);
    await press('ArrowUp');
    expect(word(host)).toBe('optimism');
    expect(options(host)[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(progressLabel(host)).toBe('1 / 3');

    await press('3', 'Digit3');
    expect(word(host)).toBe('troupe');
    back()?.click();
    await flushPromises();
    expect(word(host)).toBe('optimism');
    expect(options(host)[2]?.getAttribute('aria-pressed')).toBe('true');

    await press('3', 'Digit3');
    await press('4', 'Digit4');
    buttonNamed(host, '5I don’t know')?.click();
    await flushPromises();
    expect(finishTest).toHaveBeenCalledWith(TEST_ID, [
      { questionId: 1, optionIndex: 2 },
      { questionId: 2, optionIndex: 3 },
      { questionId: 3, optionIndex: null },
    ]);
  });

  it('keeps the answers across a remount and restores them from storage after a reload', async () => {
    getTest.mockResolvedValue(runOf());
    const first = mount();
    await flushPromises();
    await press('2', 'Digit2');
    expect(JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? '{}')).toEqual({ 7: { 1: 1 } });
    first.unmount();

    const remounted = mount();
    await flushPromises();
    expect(getTest).toHaveBeenCalledOnce();
    expect(word(remounted.host)).toBe('troupe');
    remounted.unmount();

    // A page reload loses the run registry; the saved answers bring the test back.
    releaseRun(vocabTestRunKey(TEST_ID));
    const reloaded = mount();
    await flushPromises();
    expect(getTest).toHaveBeenCalledTimes(2);
    expect(word(reloaded.host)).toBe('troupe');
    expect(progressLabel(reloaded.host)).toBe('1 / 3');
    expect(buttonNamed(reloaded.host, 'Previous')?.disabled).toBe(false);
  });

  it('keeps the answers when finishing fails and sends them again on retry', async () => {
    getTest.mockResolvedValue(runOf(1));
    finishTest.mockRejectedValueOnce(new ApiError('', 0, 'network')).mockResolvedValue(result);
    const { host } = mount();
    await flushPromises();

    await press('4', 'Digit4');
    expect(text(host.querySelector('[role="alert"] p'))).toBe(
      'Cannot reach the server. Make sure the HappyEnglish API is running, then try again.',
    );
    expect(JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? '{}')).toEqual({ 7: { 1: 3 } });

    buttonNamed(host, 'Retry')?.click();
    await flushPromises();
    expect(finishTest).toHaveBeenCalledTimes(2);
    expect(finishTest).toHaveBeenLastCalledWith(TEST_ID, [{ questionId: 1, optionIndex: 3 }]);
    expect(text(host.querySelector('.vocab-test-result__estimate'))).toBe('1,300 words');
  });

  it('shows the stored result when the test was already finished elsewhere', async () => {
    getTest
      .mockResolvedValueOnce(runOf(1))
      .mockResolvedValueOnce({ test: finished, questions: [] });
    finishTest.mockRejectedValue(new ApiError('已交卷', 409, 'test_already_finished'));
    const { host } = mount();
    await flushPromises();

    await press('1', 'Digit1');
    await flushPromises();
    expect(getTest).toHaveBeenCalledTimes(2);
    expect(text(host.querySelector('.vocab-test-result__estimate'))).toBe('1,300 words');
    expect(text(host.querySelector('.vocab-test-session__note'))).toBe(
      'The list of words you did not know stays on the device where you took the test until you save or discard it.',
    );
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows a failed load with a retry', async () => {
    getTest.mockRejectedValueOnce(new ApiError('', 0, 'network')).mockResolvedValue(runOf());
    const { host } = mount();
    await flushPromises();

    expect(text(host.querySelector('[role="alert"] p'))).toBe(
      'Cannot reach the server. Make sure the HappyEnglish API is running, then try again.',
    );
    buttonNamed(host, 'Retry')?.click();
    await flushPromises();
    expect(word(host)).toBe('optimism');
  });

  it('offers a new test instead of a useless retry when the test does not exist', async () => {
    getTest.mockRejectedValue(new ApiError('', 404, 'test_not_found'));
    const { host, router } = mount('999999');
    await flushPromises();

    expect(text(host.querySelector('[role="status"] p'))).toBe(
      'This test could not be found. Start a new one.',
    );
    expect(buttonNamed(host, 'Retry')).toBeUndefined();
    const replace = vi.spyOn(router, 'replace');
    buttonNamed(host, 'Start a new test')?.click();
    await flushPromises();
    expect(replace).toHaveBeenCalledWith('/practice/vocab-test');
    expect(router.currentRoute.value.fullPath).toBe('/practice/vocab-test');
    expect(getTest).toHaveBeenCalledOnce();
  });

  it('treats a malformed test id as a test that does not exist', async () => {
    const { host, router } = mount('abc');
    await flushPromises();

    expect(getTest).not.toHaveBeenCalled();
    expect(text(host.querySelector('[role="status"] p'))).toBe(
      'This test could not be found. Start a new one.',
    );
    expect(host.querySelector('[role="alert"]')).toBeNull();
    buttonNamed(host, 'Start a new test')?.click();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/practice/vocab-test');
  });

  it('offers to submit a test whose answers were all given before a reload', async () => {
    getTest.mockResolvedValue(runOf());
    finishTest.mockResolvedValue(result);
    // The last answer was given, but finishing failed and the page was reloaded.
    localStorage.setItem(ANSWERS_KEY, JSON.stringify({ [TEST_ID]: { 1: 0, 2: null, 3: 3 } }));
    const { host } = mount();
    await flushPromises();

    expect(progressLabel(host)).toBe('3 / 3');
    const banner = host.querySelector('.vocab-test-session__submit');
    expect(text(banner?.querySelector('p'))).toBe(
      'All questions are answered. Submit the test to see your result.',
    );
    expect(word(host)).toBe('learn');
    expect(finishTest).not.toHaveBeenCalled();

    buttonNamed(host, 'Submit test')?.click();
    await flushPromises();
    expect(finishTest).toHaveBeenCalledOnce();
    expect(finishTest).toHaveBeenCalledWith(TEST_ID, [
      { questionId: 1, optionIndex: 0 },
      { questionId: 2, optionIndex: null },
      { questionId: 3, optionIndex: 3 },
    ]);
    expect(text(host.querySelector('.vocab-test-result__estimate'))).toBe('1,300 words');
    expect(host.querySelector('.vocab-test-session__submit')).toBeNull();
  });

  it('does not offer to submit while questions are open', async () => {
    getTest.mockResolvedValue(runOf());
    const { host } = mount();
    await flushPromises();
    await press('1', 'Digit1');
    await press('2', 'Digit2');
    expect(host.querySelector('.vocab-test-session__submit')).toBeNull();
  });

  it('releases the run when the learner navigates away without the exit button', async () => {
    getTest.mockResolvedValue(runOf());
    const { router } = mount();
    await flushPromises();
    await press('2', 'Digit2');
    expect(hasRun(vocabTestRunKey(TEST_ID))).toBe(true);

    await router.push('/practice');
    await flushPromises();
    expect(hasRun(vocabTestRunKey(TEST_ID))).toBe(false);
    // The answers stay for "continue".
    expect(JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? '{}')).toEqual({ 7: { 1: 1 } });
  });

  it('leaves the test through the exit button and releases its run', async () => {
    getTest.mockResolvedValue(runOf());
    const { host, router } = mount();
    await flushPromises();
    expect(hasRun(vocabTestRunKey(TEST_ID))).toBe(true);

    host.querySelector<HTMLButtonElement>('.practice-session-shell__exit')?.click();
    await flushPromises();
    expect(hasRun(vocabTestRunKey(TEST_ID))).toBe(false);
    expect(router.currentRoute.value.fullPath).toBe('/practice/vocab-test');
  });
});
