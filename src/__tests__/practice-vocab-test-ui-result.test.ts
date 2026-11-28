import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { nextTick } from 'vue';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import VocabTestSessionView from 'src/pages/practice-session/vocab-test/VocabTestSessionView.vue';
import { vocabTestRunKey } from 'src/pages/practice-session/vocab-test/vocab-test-run';
import type { VocabTest, VocabTestResult, VocabTestRun } from 'src/models/practice-plan';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeLearnerState } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const getTest = vi.mocked(PracticePlanApi.getVocabTest);
const finishTest = vi.mocked(PracticePlanApi.finishVocabTest);
const setFavorite = vi.mocked(PracticeApi.setFavorite);

const TEST_ID = 7;
const MISSED_KEY = 'happyenglish-practice-vocab-test-missed';
const MISSED_LATER =
  'The list of words you did not know stays on the device where you took the test until you save or discard it.';

const openTest: VocabTest = {
  id: TEST_ID,
  kind: 'reading',
  localDate: '2026-11-28',
  startedAt: '2026-11-28T08:00:00.000Z',
  questionCount: 60,
  correctCount: 0,
  bands: [],
};

/** Twenty bands of three words: all known up to band 6, then one of three, then none. */
const bands = Array.from({ length: 20 }, (_, index) => ({
  band: index + 1,
  asked: 3,
  correct: index < 6 ? 3 : Number(index < 12),
}));

const finishedTest: VocabTest = {
  ...openTest,
  finishedAt: '2026-11-28T08:20:00.000Z',
  correctCount: 24,
  estimatedSize: 8000,
  bands,
};

const oneQuestion: VocabTestRun = {
  test: openTest,
  questions: [{ id: 1, headword: 'optimism', options: ['乐观', '五', '斩首', '忠实的'] }],
};

const missed = [
  { headword: 'troupe', meaning: '团, 班' },
  { headword: 'scurvy', meaning: '坏血病' },
];

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mount(): MountedPractice {
  const entry = mountPractice(VocabTestSessionView, {
    route: { path: '/practice/session/vocab-test', query: { test: String(TEST_ID) } },
  });
  mounted.push(entry);
  return entry;
}

/** Opens the one-question test and answers it, which finishes it with `result`. */
async function finishWith(result: VocabTestResult): Promise<MountedPractice> {
  getTest.mockResolvedValue(oneQuestion);
  finishTest.mockResolvedValue(result);
  const entry = mount();
  await flushPromises();
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }),
  );
  await nextTick();
  await flushPromises();
  return entry;
}

const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';
const buttonNamed = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find((button) => text(button) === label);
const saveButton = (host: HTMLElement) => buttonNamed(host, 'Save all to Saved words');
const missedHeadwords = (host: HTMLElement) =>
  [...host.querySelectorAll('.vocab-test-missed .practice-word-row__headword')].map(text);

/** A reload of the result page: the run is gone, the test comes back finished. */
async function reloadFinished(): Promise<MountedPractice> {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun(vocabTestRunKey(TEST_ID));
  getTest.mockResolvedValue({ test: finishedTest, questions: [] });
  const entry = mount();
  await flushPromises();
  return entry;
}

beforeEach(() => {
  vi.resetAllMocks();
  setFavorite.mockResolvedValue({ state: makeLearnerState({ isFavorite: true }) });
  warn = vi.spyOn(console, 'warn');
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  releaseRun(vocabTestRunKey(TEST_ID));
  await flushPromises();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('VocabTestSessionView – result', () => {
  it('shows the estimate, the score, a bar per band and the missed words', async () => {
    const { host } = await finishWith({ test: finishedTest, missed });

    expect(text(host.querySelector('.vocab-test-result__label'))).toBe('Estimated vocabulary size');
    expect(text(host.querySelector('.vocab-test-result__estimate'))).toBe('8,000 words');
    expect(host.querySelector('.vocab-test-result__meta')?.textContent).toContain(
      '24 of 60 words known',
    );
    expect(host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('100');

    const bars = [...host.querySelectorAll('rect.vocab-test-chart__bar')];
    expect(bars).toHaveLength(20);
    expect(bars.map((bar) => Math.round(Number(bar.getAttribute('height'))))).toEqual([
      ...Array<number>(6).fill(100),
      ...Array<number>(6).fill(33),
      ...Array<number>(8).fill(0),
    ]);
    const numbers = [...host.querySelectorAll('.vocab-test-chart__numbers li')].map(text);
    expect(numbers[0]).toBe('Words 1–1,000: 3 of 3 known');
    expect(numbers[19]).toBe('Words 19,001–20,000: 0 of 3 known');
    expect([...host.querySelectorAll('.vocab-test-chart__ranks span')].map(text)).toEqual([
      '1',
      '20,000',
    ]);

    const rows = [...host.querySelectorAll('.vocab-test-missed .practice-word-row')];
    expect(rows.map((row) => text(row.querySelector('.practice-word-row__headword')))).toEqual([
      'troupe',
      'scurvy',
    ]);
    expect(text(rows[0]?.querySelector('.practice-word-row__meaning'))).toBe('团, 班');
    expect(
      host.querySelector('.vocab-test-missed .practice-section-header__subtitle')?.textContent,
    ).toBe('2 words');
    // Each speaker button names its word.
    expect(
      [...host.querySelectorAll('.vocab-test-missed .practice-speak-button__button')].map(
        (button) => button.getAttribute('aria-label'),
      ),
    ).toEqual(['Play “troupe”', 'Play “scurvy”']);
  });

  it('keeps the missed words through a reload of the result until they are saved', async () => {
    await finishWith({ test: finishedTest, missed });
    expect(JSON.parse(localStorage.getItem(MISSED_KEY) ?? '{}')).toEqual({ [TEST_ID]: missed });

    const { host } = await reloadFinished();
    expect(missedHeadwords(host)).toEqual(['troupe', 'scurvy']);
    expect(host.querySelector('.vocab-test-session__note')).toBeNull();
    saveButton(host)?.click();
    await flushPromises();
    expect(setFavorite).toHaveBeenCalledTimes(2);
    expect(text(host.querySelector('.vocab-test-missed__status'))).toBe(
      'All 2 words are in your saved words.',
    );
    expect(JSON.parse(localStorage.getItem(MISSED_KEY) ?? '{}')).toEqual({});

    const again = await reloadFinished();
    expect(again.host.querySelector('.vocab-test-missed')).toBeNull();
    expect(text(again.host.querySelector('.vocab-test-session__note'))).toBe(MISSED_LATER);
  });

  it('keeps words that could not all be saved and drops a discarded list', async () => {
    setFavorite.mockRejectedValue(new ApiError('', 0, 'network'));
    const first = await finishWith({ test: finishedTest, missed });
    saveButton(first.host)?.click();
    await flushPromises();
    expect(JSON.parse(localStorage.getItem(MISSED_KEY) ?? '{}')).toEqual({ [TEST_ID]: missed });

    const { host } = await reloadFinished();
    expect(missedHeadwords(host)).toEqual(['troupe', 'scurvy']);
    buttonNamed(host, 'Discard list')?.click();
    await flushPromises();
    expect(host.querySelector('.vocab-test-missed')).toBeNull();
    expect(text(host.querySelector('.vocab-test-session__note'))).toBe(MISSED_LATER);
    expect(JSON.parse(localStorage.getItem(MISSED_KEY) ?? '{}')).toEqual({});
  });

  it('saves every missed word by its headword and adds it to the review', async () => {
    const { host } = await finishWith({ test: finishedTest, missed });

    saveButton(host)?.click();
    await flushPromises();
    expect(setFavorite.mock.calls).toEqual([
      [{ headword: 'troupe', favorite: true, addToReview: true, localDate: toLocalDate() }],
      [{ headword: 'scurvy', favorite: true, addToReview: true, localDate: toLocalDate() }],
    ]);
    expect(text(host.querySelector('.vocab-test-missed__status'))).toBe(
      'All 2 words are in your saved words.',
    );
    expect(saveButton(host)?.disabled).toBe(true);
    expect(host.querySelectorAll('.vocab-test-missed__saved')).toHaveLength(2);
  });

  it('does not ask for review cards when saved words do not go to the review', async () => {
    usePracticePreferencesStore().update('review', { addFavoritesToReview: false });
    const { host } = await finishWith({ test: finishedTest, missed: missed.slice(0, 1) });

    saveButton(host)?.click();
    await flushPromises();
    expect(setFavorite).toHaveBeenCalledOnce();
    expect(setFavorite).toHaveBeenCalledWith({ headword: 'troupe', favorite: true });
  });

  it('reports words that could not be saved and saves only those on the next try', async () => {
    setFavorite
      .mockResolvedValueOnce({ state: makeLearnerState({ isFavorite: true }) })
      .mockRejectedValueOnce(new ApiError('', 0, 'network'));
    const { host } = await finishWith({ test: finishedTest, missed });

    saveButton(host)?.click();
    await flushPromises();
    expect(text(host.querySelector('.vocab-test-missed__status'))).toBe('1 of 2 words saved.');
    expect(text(host.querySelector('.vocab-test-missed__error'))).toBe(
      'Cannot reach the server. Make sure the HappyEnglish API is running, then try again.',
    );
    expect(saveButton(host)?.disabled).toBe(false);

    saveButton(host)?.click();
    await flushPromises();
    expect(setFavorite).toHaveBeenCalledTimes(3);
    expect(setFavorite).toHaveBeenLastCalledWith(
      expect.objectContaining({ headword: 'scurvy', favorite: true }),
    );
    expect(host.querySelector('.vocab-test-missed__error')).toBeNull();
    expect(text(host.querySelector('.vocab-test-missed__status'))).toBe(
      'All 2 words are in your saved words.',
    );
  });

  it('congratulates when nothing was missed', async () => {
    const { host } = await finishWith({ test: finishedTest, missed: [] });

    expect(text(host.querySelector('.vocab-test-missed__none'))).toBe(
      'You knew every word in this test.',
    );
    expect(saveButton(host)).toBeUndefined();
  });

  it('shows an earlier result without missed words and goes back to the tests', async () => {
    getTest.mockResolvedValue({ test: finishedTest, questions: [] });
    const { host, router } = mount();
    await flushPromises();

    expect(text(host.querySelector('.vocab-test-result__estimate'))).toBe('8,000 words');
    expect(host.querySelectorAll('rect.vocab-test-chart__bar')).toHaveLength(20);
    expect(host.querySelector('.vocab-test-missed')).toBeNull();
    expect(text(host.querySelector('.vocab-test-session__note'))).toBe(MISSED_LATER);
    expect(host.querySelector('.practice-session-shell__progress-label')).toBeNull();

    [...host.querySelectorAll('button')]
      .find((button) => text(button) === 'Back to vocabulary tests')
      ?.click();
    await flushPromises();
    expect(hasRun(vocabTestRunKey(TEST_ID))).toBe(false);
    expect(router.currentRoute.value.fullPath).toBe('/practice/vocab-test');
  });
});

describe('PracticeSpeakButton names', () => {
  it('keeps "Play audio" without a label and uses the label when one is given', () => {
    const plain = mountPractice(PracticeSpeakButton, { props: { text: 'troupe' } });
    const named = mountPractice(PracticeSpeakButton, {
      props: { text: 'troupe', label: 'Play “troupe”' },
    });
    mounted.push(plain, named);
    expect(plain.host.querySelector('button')?.getAttribute('aria-label')).toBe('Play audio');
    expect(named.host.querySelector('button')?.getAttribute('aria-label')).toBe('Play “troupe”');
  });
});
