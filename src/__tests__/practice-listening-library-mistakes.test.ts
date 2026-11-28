import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import type { PagedResult } from 'src/models/practice';
import type { SentenceErrorItem } from 'src/models/practice-listening';
import SentenceMistakesPanel from 'src/pages/practice-page/listening/SentenceMistakesPanel.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const api = vi.mocked(PracticeListeningApi);

const PanelInPage = defineComponent({
  name: 'PanelInPage',
  setup: () => () => [h(SentenceMistakesPanel), h(ConfirmDialog, { group: 'practice' })],
});

function makeItem(id: number, overrides: Partial<SentenceErrorItem> = {}): SentenceErrorItem {
  return {
    id,
    ordinal: id,
    textEn: `Sentence number ${id} was hard to hear.`,
    textZh: '',
    dictationAttempts: 1,
    dictationBest: 0.5,
    dictationLast: 0.75,
    lastInput: `sentence number ${id} was hard`,
    inErrorBook: true,
    materialId: 4,
    materialTitle: 'Morning news',
    dictatedAt: '2026-11-27T12:00:00.000Z',
    dictatedDate: '2026-11-27',
    ...overrides,
  };
}

function page(items: SentenceErrorItem[], total = items.length, number = 1) {
  const result: PagedResult<SentenceErrorItem> = { items, total, page: number, pageSize: 20 };
  return result;
}

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mountPanel(): MountedPractice {
  const result = mountPractice(PanelInPage, { route: { path: '/practice/mistakes' } });
  mounted.push(result);
  return result;
}

const all = (selector: string): HTMLElement[] => [
  ...document.body.querySelectorAll<HTMLElement>(selector),
];
const withText = (selector: string, text: string): HTMLElement | undefined =>
  all(selector).find((element) => element.textContent?.includes(text));
const rowCheckbox = (index: number): HTMLInputElement | null | undefined =>
  all('.sentence-mistake')[index]?.querySelector<HTMLInputElement>('input[type="checkbox"]');

async function click(element: HTMLElement | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.click();
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listSentenceErrors.mockResolvedValue(
    page([makeItem(1), makeItem(2, { lastInput: '', dictationLast: 0 }), makeItem(3)]),
  );
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('sentence mistakes panel', () => {
  it('shows the loading state, then each sentence with its source and last result', async () => {
    let resolve: (value: PagedResult<SentenceErrorItem>) => void = () => undefined;
    api.listSentenceErrors.mockReturnValue(new Promise((done) => (resolve = done)));
    const { host } = mountPanel();
    expect(host.querySelector('.practice-async-state--loading')).not.toBeNull();

    resolve(page([makeItem(1), makeItem(2, { lastInput: '', dictationLast: 0 })], 2));
    await flushPromises();

    expect(api.listSentenceErrors).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    const [first, second] = all('.sentence-mistake').map((row) => row.textContent ?? '');
    expect(first).toContain('Sentence number 1 was hard to hear.');
    expect(first).toContain('You typed: sentence number 1 was hard');
    expect(first).toContain('Morning news');
    expect(first).toContain(new Date(2026, 10, 27).toLocaleDateString('en-US'));
    expect(first).toContain('Accuracy 75%');
    expect(second).toContain('Nothing was typed');
    expect(second).toContain('Accuracy 0%');
    expect(host.textContent).toContain('2 sentences');
    expect(host.querySelector('.p-paginator')).toBeNull();
  });

  it('shows the empty state and cannot start a practice without sentences', async () => {
    api.listSentenceErrors.mockResolvedValue(page([], 0));
    const { host } = mountPanel();
    await flushPromises();

    expect(host.textContent).toContain('No sentence mistakes.');
    expect(withText('button', 'Practice these')?.hasAttribute('disabled')).toBe(true);
  });

  it('shows a failed load as an error and retries', async () => {
    api.listSentenceErrors.mockRejectedValueOnce(new ApiError('boom', 500, 'internal_error'));
    const { host } = mountPanel();
    await flushPromises();

    expect(host.querySelector('.practice-async-state--error')?.textContent).toContain(
      'The server ran into a problem',
    );
    expect(host.textContent).not.toContain('No sentence mistakes.');

    await click(withText('.practice-async-state--error button', 'Retry'));
    expect(all('.sentence-mistake')).toHaveLength(3);
  });

  it('pages through more sentences than fit on one page', async () => {
    api.listSentenceErrors.mockResolvedValue(page([makeItem(1), makeItem(2)], 45));
    const { host } = mountPanel();
    await flushPromises();
    await click(rowCheckbox(0));

    await click(host.querySelector<HTMLElement>('.p-paginator-next'));

    expect(api.listSentenceErrors).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
    expect(withText('button', 'Remove selected')?.textContent).toContain('Remove selected (0)');
  });

  it('removes the selected sentences after the confirmation', async () => {
    api.removeSentenceErrors.mockResolvedValue({ removed: 2 });
    const { host } = mountPanel();
    await flushPromises();
    const remove = () => withText('button', 'Remove selected');
    expect(remove()?.hasAttribute('disabled')).toBe(true);

    await click(rowCheckbox(0));
    await click(rowCheckbox(2));
    expect(remove()?.textContent).toContain('Remove selected (2)');
    await click(remove());
    expect(withText('.p-confirmdialog-message', 'Remove 2 sentences')).toBeDefined();
    await click(all('.p-confirmdialog-accept-button')[0]);

    expect(api.removeSentenceErrors).toHaveBeenCalledWith([1, 3]);
    expect(host.querySelector('.listening-message--success')?.textContent).toContain(
      'Removed 2 sentences from the mistake book.',
    );
    expect(api.listSentenceErrors).toHaveBeenCalledTimes(2);
    expect(remove()?.textContent).toContain('Remove selected (0)');
  });

  it('selects every sentence of the page at once', async () => {
    mountPanel();
    await flushPromises();
    const selectAll = withText('.sentence-mistakes__select-all', 'Select all on this page');

    await click(selectAll?.querySelector('input'));
    expect(withText('button', 'Remove selected')?.textContent).toContain('Remove selected (3)');
    expect(all('.sentence-mistake.is-selected')).toHaveLength(3);

    await click(selectAll?.querySelector('input'));
    expect(withText('button', 'Remove selected')?.textContent).toContain('Remove selected (0)');
  });

  it('keeps the selection when the removal fails', async () => {
    api.removeSentenceErrors.mockRejectedValue(new ApiError('down', 0, 'network'));
    const { host } = mountPanel();
    await flushPromises();

    await click(rowCheckbox(1));
    await click(withText('button', 'Remove selected'));
    await click(all('.p-confirmdialog-accept-button')[0]);

    expect(host.querySelector('.listening-message--danger')?.textContent).toContain(
      'Cannot reach the server',
    );
    expect(withText('button', 'Remove selected')?.textContent).toContain('Remove selected (1)');
    expect(api.listSentenceErrors).toHaveBeenCalledTimes(1);
  });

  it('practises every sentence mistake in sentence dictation', async () => {
    const { push } = mountPanel();
    await flushPromises();

    await click(withText('button', 'Practice these'));

    expect(push).toHaveBeenCalledWith('/practice/session/listening?scope=errors&mode=dictation');
  });
});
