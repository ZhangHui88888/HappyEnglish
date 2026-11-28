import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import type { ConfirmationOptions } from 'primevue/confirmationoptions';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import type { ReviewSummary } from 'src/models/practice';
import PracticeSettingsDialog from 'src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const { confirmRequire, confirmClose } = vi.hoisted(() => ({
  confirmRequire: vi.fn(),
  confirmClose: vi.fn(),
}));
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: confirmClose }),
}));

class ResizeObserverStub {
  observe = (): void => undefined;
  unobserve = (): void => undefined;
  disconnect = (): void => undefined;
}

const SUMMARY: ReviewSummary = {
  inReview: 120,
  dueNow: 0,
  reviewedToday: 15,
  remainingToday: 85,
  nextDueDate: '2026-12-03',
};

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
  confirmRequire.mockReset();
  confirmClose.mockReset();
  vi.mocked(PracticeApi.getReviewSummary).mockReset().mockResolvedValue(SUMMARY);
  vi.mocked(PracticeApi.clearReview).mockReset().mockResolvedValue({ cleared: 120 });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  resetOverlayCloseStackForTests();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

async function openReviewTab(): Promise<void> {
  const host = defineComponent({
    name: 'ReviewHost',
    setup: () => () => h(PracticeSettingsDialog, { visible: true, tab: 'review' }),
  });
  mounted.push(mountPractice(host));
  await flushPromises();
}

const body = () => document.body.querySelector<HTMLElement>('.p-dialog') ?? document.body;
const summaryValues = () =>
  [...body().querySelectorAll('.settings-review-summary__item')].map((item) => [
    item.querySelector('dt')?.textContent?.trim(),
    item.querySelector('dd')?.textContent?.trim(),
  ]);
const buttonByText = (text: string) =>
  [...body().querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.trim() === text,
  );
const lastConfirmation = (): ConfirmationOptions => {
  const options = confirmRequire.mock.calls.at(-1)?.[0] as ConfirmationOptions | undefined;
  if (!options) throw new Error('No confirmation was requested');
  return options;
};

describe('review tab', () => {
  it('shows the loading state, then the summary for the current daily limit', async () => {
    let resolve: (summary: ReviewSummary) => void = () => undefined;
    vi.mocked(PracticeApi.getReviewSummary).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await openReviewTab();
    expect(body().querySelector('.practice-async-state--loading')?.textContent).toContain(
      'Loading…',
    );
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledWith({ dailyLimit: 100 });
    resolve(SUMMARY);
    await flushPromises();
    expect(summaryValues()).toEqual([
      ['In review', '120'],
      ['Due now', '0'],
      ['Reviewed today', '15'],
      ['Left today', '85'],
      ['Next due', 'Dec 3, 2026'],
    ]);
  });

  it('shows a failed summary as an error with retry, never as empty', async () => {
    vi.mocked(PracticeApi.getReviewSummary)
      .mockRejectedValueOnce(new ApiError('down', 0, 'network'))
      .mockResolvedValueOnce({ ...SUMMARY, dueNow: 4 });
    await openReviewTab();
    const error = body().querySelector('.practice-async-state--error');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(summaryValues()).toEqual([]);
    error?.querySelector('button')?.click();
    await flushPromises();
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledTimes(2);
    expect(summaryValues()).toContainEqual(['Due now', '4']);
  });

  it('writes the daily limit and the saved-word switch, and reloads the summary', async () => {
    await openReviewTab();
    const store = usePracticePreferencesStore();
    const limit = body().querySelector<HTMLInputElement>('.p-inputnumber-input');
    limit?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true }),
    );
    await flushPromises();
    expect(store.preferences.review.dailyLimit).toBe(110);
    expect(PracticeApi.getReviewSummary).toHaveBeenLastCalledWith({ dailyLimit: 110 });
    body().querySelector<HTMLInputElement>('input[role="switch"]')?.click();
    await nextTick();
    expect(store.preferences.review.addFavoritesToReview).toBe(false);
  });

  it('asks for confirmation in the practice group before clearing the schedule', async () => {
    await openReviewTab();
    buttonByText('Clear')?.click();
    expect(confirmRequire).toHaveBeenCalledOnce();
    const options = lastConfirmation();
    expect(options).toMatchObject({
      group: 'practice',
      header: 'Clear the review schedule?',
      message: 'Every word leaves review and its schedule is lost. This cannot be undone.',
    });
    expect(PracticeApi.clearReview).not.toHaveBeenCalled();
    options.accept?.();
    await flushPromises();
    expect(PracticeApi.clearReview).toHaveBeenCalledOnce();
    expect(PracticeApi.getReviewSummary).toHaveBeenCalledTimes(2);
    expect(body().querySelector('.settings-review__result')?.textContent).toContain(
      '120 words taken out of review.',
    );
  });

  it('does nothing when the confirmation is rejected', async () => {
    await openReviewTab();
    buttonByText('Clear')?.click();
    lastConfirmation().reject?.();
    await flushPromises();
    expect(PracticeApi.clearReview).not.toHaveBeenCalled();
  });

  it('closes an open confirmation on Escape and keeps the dialog open', async () => {
    await openReviewTab();
    buttonByText('Clear')?.click();
    await nextTick();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await nextTick();
    expect(confirmClose).toHaveBeenCalledOnce();
    expect(body().querySelector('.settings-review')).not.toBeNull();
  });

  it('reports a failed clear inline', async () => {
    vi.mocked(PracticeApi.clearReview).mockRejectedValue(
      new ApiError('boom', 500, 'internal_error'),
    );
    await openReviewTab();
    buttonByText('Clear')?.click();
    lastConfirmation().accept?.();
    await flushPromises();
    const error = body().querySelector('.settings-review__error');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(error?.textContent?.trim()).not.toBe('');
    expect(body().querySelector('.settings-review__result')).toBeNull();
  });
});
