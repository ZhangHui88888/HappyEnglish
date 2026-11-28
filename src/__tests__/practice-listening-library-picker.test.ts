import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import PracticeMaterialPicker from 'src/components/practice/PracticeMaterialPicker.vue';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import { ApiError } from 'src/services/api-client';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const api = vi.mocked(PracticeListeningApi);

const MATERIALS: ListeningMaterialSummary[] = [
  {
    id: 7,
    sourceType: 'chapter',
    title: 'Chapter One',
    bookId: 'book-1',
    chapterId: 'chapter-1',
    bookTitle: 'The Novel',
    sentenceCount: 20,
    wordCount: 310,
    createdAt: '2026-11-20T12:00:00.000Z',
    progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
  },
  {
    id: 8,
    sourceType: 'story',
    title: 'A short story',
    sentenceCount: 9,
    wordCount: 150,
    createdAt: '2026-11-21T12:00:00.000Z',
    progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
  },
];

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mountPicker(props: Record<string, unknown> = {}): MountedPractice {
  const result = mountPractice(PracticeMaterialPicker, { props });
  mounted.push(result);
  return result;
}

/** Dispatches the event itself: the clear icon is an SVG element, which has no `click()`. */
async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

const options = (): HTMLElement[] => [
  ...document.body.querySelectorAll<HTMLElement>('.p-select-option'),
];

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listMaterials.mockResolvedValue({ materials: MATERIALS });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('PracticeMaterialPicker', () => {
  it('lists every material with its source and emits the picked id', async () => {
    const update = vi.fn();
    const { host } = mountPicker({ 'onUpdate:materialId': update });
    await flushPromises();

    expect(api.listMaterials).toHaveBeenCalledWith();
    expect(host.querySelector('.p-select-label')?.textContent).toContain(
      'Choose a listening material',
    );
    await click(host.querySelector('.p-select'));
    const text = (option: HTMLElement, part: string) =>
      option.querySelector(`.practice-material-picker__${part}`)?.textContent?.trim();
    expect(options().map((option) => [text(option, 'title'), text(option, 'source')])).toEqual([
      ['Chapter One', 'Novel chapter · The Novel'],
      ['A short story', 'AI story'],
    ]);

    // PrimeVue's Select picks an option on mousedown.
    options()[1]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushPromises();

    expect(update).toHaveBeenCalledWith(8);
  });

  it('puts the focus into its labelled filter box when the list opens', async () => {
    const { host } = mountPicker();
    await flushPromises();

    await click(host.querySelector('.p-select'));
    await vi.waitFor(() => {
      const filter = document.body.querySelector<HTMLInputElement>('.p-select-filter');
      expect(filter?.getAttribute('aria-label')).toBe('Filter materials');
      expect(filter?.placeholder).toBe('Filter materials');
      expect(document.activeElement).toBe(filter);
    });
  });

  it('shows the selected material and clears it to undefined', async () => {
    const update = vi.fn();
    const { host } = mountPicker({ materialId: 7, 'onUpdate:materialId': update });
    await flushPromises();

    expect(host.querySelector('.p-select-label')?.textContent).toContain('Chapter One');
    await click(host.querySelector('[data-pc-section="clearicon"]'));

    expect(update).toHaveBeenCalledWith(undefined);
  });

  it('passes attributes such as the input id to the select', async () => {
    const { host } = mountPicker({ inputId: 'plan-material', class: 'wide' });
    await flushPromises();

    expect(host.querySelector('.p-select')?.classList.contains('wide')).toBe(true);
    expect(host.querySelector('#plan-material')).not.toBeNull();
  });

  it('shows a failed load with a retry', async () => {
    api.listMaterials.mockRejectedValueOnce(new ApiError('down', 0, 'network'));
    const { host } = mountPicker();
    await flushPromises();

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Cannot reach the server');
    await click(alert?.querySelector('button'));

    expect(api.listMaterials).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('says how to add material when there is none', async () => {
    api.listMaterials.mockResolvedValue({ materials: [] });
    const { host } = mountPicker();
    await flushPromises();

    await click(host.querySelector('.p-select'));

    expect(document.body.textContent).toContain('No listening materials yet.');
  });
});
