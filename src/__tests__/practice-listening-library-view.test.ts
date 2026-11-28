import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { defineComponent, h } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import PracticeListeningView from 'src/pages/practice-page/views/PracticeListeningView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const api = vi.mocked(PracticeListeningApi);

/** The view inside the page's confirm dialog, as PracticePage.vue renders it. */
const ViewInPage = defineComponent({
  name: 'ViewInPage',
  setup: () => () => [h(PracticeListeningView), h(ConfirmDialog, { group: 'practice' })],
});

function makeMaterial(overrides: Partial<ListeningMaterialSummary> = {}): ListeningMaterialSummary {
  return {
    id: 7,
    sourceType: 'chapter',
    title: 'Chapter One',
    bookId: 'book-1',
    chapterId: 'chapter-1',
    bookTitle: 'The Novel',
    sentenceCount: 20,
    wordCount: 310,
    lastStudiedAt: '2026-11-27T12:00:00.000Z',
    createdAt: '2026-11-20T12:00:00.000Z',
    progress: { rated: 6, understood: 3, fuzzy: 2, lost: 1, dictated: 4, averageAccuracy: 0.85 },
    ...overrides,
  };
}

const customMaterial = (): ListeningMaterialSummary => {
  const material = makeMaterial({
    id: 8,
    sourceType: 'custom',
    title: 'Pasted text',
    sentenceCount: 3,
    wordCount: 12,
    progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
  });
  delete material.bookId;
  delete material.chapterId;
  delete material.bookTitle;
  delete material.lastStudiedAt;
  return material;
};

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mountView(): MountedPractice {
  const result = mountPractice(ViewInPage, { route: { path: '/practice/listening' } });
  mounted.push(result);
  return result;
}

const all = (selector: string): HTMLElement[] => [
  ...document.body.querySelectorAll<HTMLElement>(selector),
];
const withText = (selector: string, text: string): HTMLElement | undefined =>
  all(selector).find((element) => element.textContent?.includes(text));
const buttonByLabel = (label: string): HTMLButtonElement | undefined =>
  all('button').find(
    (button) => button.getAttribute('aria-label') === label || button.textContent?.trim() === label,
  ) as HTMLButtonElement | undefined;

async function click(element: HTMLElement | undefined): Promise<void> {
  expect(element, 'element to click').toBeDefined();
  element?.click();
  await flushPromises();
}

async function type(input: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
  expect(input, 'input to type into').not.toBeNull();
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listMaterials.mockResolvedValue({ materials: [makeMaterial(), customMaterial()] });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('listening view: material list', () => {
  it('shows the loading state, then every material with its progress', async () => {
    let resolve: (value: { materials: ListeningMaterialSummary[] }) => void = () => undefined;
    api.listMaterials.mockReturnValue(new Promise((done) => (resolve = done)));
    const { host } = mountView();

    expect(host.querySelector('.practice-async-state--loading')).not.toBeNull();
    resolve({ materials: [makeMaterial(), customMaterial()] });
    await flushPromises();

    const cards = all('.listening-card');
    expect(cards).toHaveLength(2);
    const [chapter, custom] = cards.map((card) => card.textContent ?? '');
    expect(chapter).toContain('Chapter One');
    expect(chapter).toContain('Novel chapter · The Novel');
    expect(chapter).toContain('20 sentences · 310 words');
    expect(chapter).toContain(
      `Last studied ${new Date('2026-11-27T12:00:00Z').toLocaleDateString('en-US')}`,
    );
    expect(chapter).toMatch(/Got it\s*3/);
    expect(chapter).toMatch(/Fuzzy\s*2/);
    expect(chapter).toMatch(/Lost\s*1/);
    expect(chapter).toMatch(/Not rated\s*14/);
    expect(chapter).toContain('Dictated 4 of 20 · average accuracy 85%');
    expect(custom).toContain('Custom text');
    expect(custom).toContain('Not studied yet');
    expect(custom).toContain('No sentence dictated yet');
    expect(api.listMaterials).toHaveBeenCalledWith();
  });

  it('draws the rating bar in proportion to the sentences', async () => {
    mountView();
    await flushPromises();

    const widths = all('.listening-card')[0]?.querySelectorAll<HTMLElement>(
      '.listening-progress__bar > span',
    );
    expect([...(widths ?? [])].map((segment) => segment.style.width)).toEqual([
      '15%',
      '10%',
      '5%',
      '70%',
    ]);
  });

  it('explains both ways to add a material while the list is empty', async () => {
    api.listMaterials.mockResolvedValue({ materials: [] });
    api.listCandidateBooks.mockResolvedValue({ books: [] });
    const { host } = mountView();
    await flushPromises();

    const empty = host.querySelector('.listening-empty');
    expect(empty?.textContent).toContain('No listening materials yet');
    expect(empty?.textContent).toContain('Import a chapter of one of your novels');
    expect(empty?.textContent).toContain('Paste any English text');

    await click(withText('.listening-empty button', 'From a novel chapter'));
    expect(api.listCandidateBooks).toHaveBeenCalledTimes(1);
    expect(withText('.p-dialog-title', 'Import a novel chapter')).toBeDefined();
  });

  it('opens the custom text dialog from the empty state', async () => {
    api.listMaterials.mockResolvedValue({ materials: [] });
    mountView();
    await flushPromises();

    await click(withText('.listening-empty button', 'Custom text'));

    expect(withText('.p-dialog-title', 'Add custom text')).toBeDefined();
  });

  it('shows a failed load as an error with retry, never as an empty list', async () => {
    api.listMaterials.mockRejectedValueOnce(new ApiError('down', 0, 'network'));
    const { host } = mountView();
    await flushPromises();

    const failure = host.querySelector('.practice-async-state--error');
    expect(failure?.textContent).toContain('Cannot reach the server');
    expect(host.querySelector('.listening-empty')).toBeNull();

    await click(withText('.practice-async-state--error button', 'Retry'));

    expect(api.listMaterials).toHaveBeenCalledTimes(2);
    expect(all('.listening-card')).toHaveLength(2);
  });
});

describe('listening view: material actions', () => {
  it('opens the three modes and the review of fuzzy and lost sentences', async () => {
    const { push } = mountView();
    await flushPromises();
    const card = all('.listening-card')[0];
    const button = (text: string) =>
      [...(card?.querySelectorAll<HTMLElement>('button') ?? [])].find((element) =>
        element.textContent?.includes(text),
      );

    // Every card has these three buttons: their accessible names name the material.
    expect(button('Marking')?.getAttribute('aria-label')).toBe('Marking: Chapter One');
    expect(button('Audio playback')?.getAttribute('aria-label')).toBe(
      'Audio playback: Chapter One',
    );
    await click(button('Marking'));
    await click(button('Sentence dictation'));
    await click(button('Audio playback'));
    await click(button('Practice fuzzy and lost (3)'));

    expect(push.mock.calls.map(([url]) => url)).toEqual([
      '/practice/session/listening?material=7&mode=marking',
      '/practice/session/listening?material=7&mode=dictation',
      '/practice/session/listening?material=7&mode=playback',
      '/practice/session/listening?material=7&mode=marking&scope=review',
    ]);
  });

  it('offers the review only when sentences were rated fuzzy or lost', async () => {
    mountView();
    await flushPromises();

    expect(withText('.listening-card', 'Pasted text')?.textContent).not.toContain('Practice fuzzy');
  });

  it('renames a material with a trimmed title and reloads the list', async () => {
    api.renameMaterial.mockResolvedValue({ material: makeMaterial({ title: 'New name' }) });
    mountView();
    await flushPromises();

    await click(buttonByLabel('Rename “Chapter One”'));
    const input = document.body.querySelector<HTMLInputElement>('.p-dialog input');
    expect(input?.value).toBe('Chapter One');
    await type(input, '  New name  ');
    await click(buttonByLabel('Save'));

    expect(api.renameMaterial).toHaveBeenCalledWith(7, 'New name');
    expect(api.listMaterials).toHaveBeenCalledTimes(2);
    // The dialog leaves with a transition (animation frames), so wait for it.
    await vi.waitFor(() => expect(document.body.querySelector('.p-dialog')).toBeNull());
  });

  it('does not rename to an empty title and shows a failed rename in the dialog', async () => {
    api.renameMaterial.mockRejectedValue(new ApiError('gone', 404, 'material_not_found'));
    mountView();
    await flushPromises();

    await click(buttonByLabel('Rename “Chapter One”'));
    const input = document.body.querySelector<HTMLInputElement>('.p-dialog input');
    await type(input, '   ');
    await click(buttonByLabel('Save'));
    expect(withText('.p-dialog', 'Enter a title.')).toBeDefined();
    expect(api.renameMaterial).not.toHaveBeenCalled();

    await type(input, 'Better');
    await click(buttonByLabel('Save'));
    expect(api.renameMaterial).toHaveBeenCalledWith(7, 'Better');
    expect(withText('.p-dialog [role="alert"]', 'could not be found')).toBeDefined();
  });

  it('deletes a material only after the confirmation', async () => {
    api.deleteMaterial.mockResolvedValue(undefined);
    mountView();
    await flushPromises();

    await click(buttonByLabel('Delete “Chapter One”'));
    expect(withText('.p-confirmdialog-message', 'Delete “Chapter One”?')).toBeDefined();
    await click(all('.p-confirmdialog-reject-button')[0]);
    expect(api.deleteMaterial).not.toHaveBeenCalled();

    await click(buttonByLabel('Delete “Chapter One”'));
    await click(all('.p-confirmdialog-accept-button')[0]);

    expect(api.deleteMaterial).toHaveBeenCalledWith(7);
    expect(api.listMaterials).toHaveBeenCalledTimes(2);
  });

  it('shows a failed delete as an inline message', async () => {
    api.deleteMaterial.mockRejectedValue(new ApiError('boom', 500, 'internal_error'));
    const { host } = mountView();
    await flushPromises();

    await click(buttonByLabel('Delete “Pasted text”'));
    await click(all('.p-confirmdialog-accept-button')[0]);

    const alert = host.querySelector('.listening-message--danger');
    expect(alert?.textContent).toContain('The server ran into a problem');
    await click(buttonByLabel('Dismiss message'));
    expect(host.querySelector('.listening-message--danger')).toBeNull();
  });
});
