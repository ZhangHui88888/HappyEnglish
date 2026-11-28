import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { ListeningMaterialDetail } from 'src/models/practice-listening';
import PracticeListeningView from 'src/pages/practice-page/views/PracticeListeningView.vue';
import { textProblem, titleProblem } from 'src/pages/practice-page/listening/listening-validation';
import { ApiError } from 'src/services/api-client';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const api = vi.mocked(PracticeListeningApi);

const CREATED: ListeningMaterialDetail = {
  id: 31,
  sourceType: 'custom',
  title: 'My text',
  sentenceCount: 2,
  wordCount: 6,
  createdAt: '2026-11-28T12:00:00.000Z',
  progress: { rated: 0, understood: 0, fuzzy: 0, lost: 0, dictated: 0 },
  sentences: [],
  names: [],
};

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

const dialog = (): HTMLElement | null => document.body.querySelector('.p-dialog');
const dialogText = (): string => dialog()?.textContent ?? '';
const titleInput = (): HTMLInputElement | null =>
  document.body.querySelector<HTMLInputElement>('.p-dialog input');
const textArea = (): HTMLTextAreaElement | null =>
  document.body.querySelector<HTMLTextAreaElement>('.p-dialog textarea');
const submitButton = (): HTMLButtonElement | null =>
  document.body.querySelector<HTMLButtonElement>('.p-dialog button[type="submit"]');

async function click(element: HTMLElement | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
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

async function openDialog(): Promise<void> {
  const result = mountPractice(PracticeListeningView, { route: { path: '/practice/listening' } });
  mounted.push(result);
  await flushPromises();
  const open = [...result.host.querySelectorAll<HTMLElement>('.practice-section-header button')];
  await click(open.find((button) => button.textContent?.includes('Custom text')));
}

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  api.listMaterials.mockResolvedValue({ materials: [] });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('listening view: custom text dialog', () => {
  it('names both missing fields after a submit attempt and sends nothing', async () => {
    await openDialog();
    expect(dialogText()).toContain('Add custom text');
    expect(dialogText()).toContain('0 / 20,000');
    expect(dialogText()).not.toContain('Enter a title.');

    await click(submitButton());

    expect(dialogText()).toContain('Enter a title.');
    expect(dialogText()).toContain('Paste some English text.');
    expect(titleInput()?.getAttribute('aria-invalid')).toBe('true');
    expect(api.createMaterial).not.toHaveBeenCalled();
  });

  it('rejects a text without English letters and a title over the limit', async () => {
    await openDialog();
    await type(titleInput(), 'x'.repeat(201));
    await type(textArea(), '江晨回到了家。');

    await click(submitButton());

    expect(dialogText()).toContain('The title can have at most 200 characters.');
    expect(dialogText()).toContain('The text contains no English letters.');
    expect(api.createMaterial).not.toHaveBeenCalled();
  });

  it('reports too much text at once and counts the trimmed characters', async () => {
    await openDialog();
    await type(textArea(), `  ${'a'.repeat(20_001)}  `);

    expect(dialogText()).toContain('20,001 / 20,000');
    expect(document.body.querySelector('.listening-field__note.is-alert')).not.toBeNull();
    expect(dialogText()).toContain('The text has more than 20,000 characters.');
  });

  it('creates the material with the trimmed title and shows it ready', async () => {
    api.createMaterial.mockResolvedValue({ material: CREATED });
    await openDialog();
    await type(titleInput(), '  My text  ');
    await type(textArea(), 'Hello there. How are you?');

    await click(submitButton());

    expect(api.createMaterial).toHaveBeenCalledWith({
      title: 'My text',
      text: 'Hello there. How are you?',
    });
    expect(document.body.querySelector('.listening-import-notice')?.textContent).toContain(
      '“My text” is ready: 2 sentences.',
    );
    expect(api.listMaterials).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(dialog()).toBeNull());
  });

  it('submits from the keyboard: Enter in a field submits the dialog form', async () => {
    api.createMaterial.mockResolvedValue({ material: CREATED });
    await openDialog();
    await type(titleInput(), 'My text');
    await type(textArea(), 'Hello there. How are you?');

    // Enter in a text input submits its form (implicit submission), which jsdom does not do.
    const form = document.body.querySelector<HTMLFormElement>('.p-dialog form');
    expect(submitButton()?.getAttribute('form')).toBe(form?.id);
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flushPromises();

    expect(api.createMaterial).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open with the server error', async () => {
    api.createMaterial.mockRejectedValue(new ApiError('too long', 400, 'text_too_long'));
    await openDialog();
    await type(titleInput(), 'Long');
    await type(textArea(), 'Some text.');

    await click(submitButton());

    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      'The text is too long.',
    );
    expect(titleInput()?.value).toBe('Long');
  });
});

describe('listening material validation', () => {
  it('checks titles and texts like the server does', () => {
    expect(titleProblem('   ')).toBe('required');
    expect(titleProblem(` ${'t'.repeat(200)} `)).toBeUndefined();
    expect(titleProblem('t'.repeat(201))).toBe('tooLong');
    expect(textProblem(' \n ')).toBe('required');
    expect(textProblem('！？。')).toBe('notEnglish');
    expect(textProblem(`\n${'a'.repeat(20_000)}\n`)).toBeUndefined();
    expect(textProblem('a'.repeat(20_001))).toBe('tooLong');
  });
});
