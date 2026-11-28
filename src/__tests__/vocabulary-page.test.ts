import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { VocabularyEntry } from 'src/models/learning';
import VocabularyPage from 'src/pages/VocabularyPage.vue';
import { LearningApi } from 'src/services/learning-api';
import { PracticeApi } from 'src/services/practice-api';
import { useVocabularyStore } from 'src/stores/vocabulary';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/learning-api');
vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const getVocabulary = vi.mocked(LearningApi.getIeltsVocabulary);

const SAMPLE: VocabularyEntry[] = [
  { id: 1, headword: 'abandon', definitionZh: 'vt. 放弃' },
  { id: 2, headword: 'absolute', definitionZh: 'adj. 绝对的' },
  { id: 3, headword: 'academic', definitionZh: '' },
];

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

async function mountPage(locale?: string): Promise<HTMLElement> {
  const result = mountPractice(VocabularyPage, {
    route: { path: '/vocabulary' },
    ...(locale ? { locale } : {}),
  });
  mounted.push(result);
  await flushPromises();
  return result.host;
}

async function click(element: Element | null | undefined): Promise<void> {
  expect(element, 'element to click').toBeTruthy();
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises();
}

async function search(host: HTMLElement, text: string): Promise<void> {
  const input = host.querySelector<HTMLInputElement>('input[type="search"]');
  expect(input).toBeTruthy();
  if (!input) return;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

const text = (node: Element | null | undefined): string =>
  node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const buttonByText = (root: ParentNode, label: string): HTMLButtonElement | undefined =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find((button) => text(button) === label);

const headwords = (host: HTMLElement): string[] =>
  [...host.querySelectorAll('.vocabulary-word-list__copy strong')].map(text);

beforeEach(() => {
  vi.resetAllMocks();
  warn = vi.spyOn(console, 'warn');
  getVocabulary.mockResolvedValue({ entries: SAMPLE });
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  document.body.innerHTML = '';
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('VocabularyPage', () => {
  it('shows a loading state, then the words to learn with the figures of the list', async () => {
    useVocabularyStore().setMastered(2, true);
    let release: (value: { entries: VocabularyEntry[] }) => void = () => undefined;
    getVocabulary.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const host = await mountPage();
    expect(host.querySelector('.practice-async-state--loading')).not.toBeNull();

    release({ entries: SAMPLE });
    await flushPromises();

    expect(text(host.querySelector('h1'))).toBe('My vocabulary');
    expect(text(host.querySelector('.vocabulary-summary__eyebrow'))).toBe('Reading word list');
    const parts = (selector: string): string[][] =>
      [...host.querySelectorAll(selector)].map((node) => [...node.children].map(text));
    expect(parts('.vocabulary-summary__total')).toEqual([['3', 'Words in the list']]);
    expect(parts('.vocabulary-summary__figure')).toEqual([
      ['', 'To learn', '2'],
      ['', 'Known', '1'],
    ]);
    expect(text(host.querySelector('.vocabulary-summary__progress-title'))).toBe(
      'Known so far 33%',
    );
    expect([...host.querySelectorAll('.vocabulary-toolbar__groups button')].map(text)).toEqual([
      'To learn (2)',
      'Known (1)',
    ]);
    expect(headwords(host)).toEqual(['abandon', 'academic']);
    const items = [...host.querySelectorAll('.vocabulary-word-list__item')];
    expect(items[0]?.querySelector('strong')?.getAttribute('lang')).toBe('en');
    expect(text(items[0]?.querySelector('p'))).toBe('vt. 放弃');
    expect(text(items[1]?.querySelector('p'))).toBe('No definition available');
    const action = items[0]?.querySelector('button');
    expect(text(action)).toBe('Mark as known');
    expect(action?.getAttribute('aria-label')).toBe('Mark as known: abandon');
    expect(text(host.querySelector('.vocabulary-word-list__status'))).toBe('1 / 1 · 2 words');
    expect(text(host.querySelector('.vocabulary-page__footnote'))).toBe(
      'Mastery applies to every word list and book and is saved on your local server.',
    );
  });

  it('marks a word as known and brings it back from the known group', async () => {
    const vocabulary = useVocabularyStore();
    const host = await mountPage();

    await click(buttonByText(host, 'Mark as known'));
    expect(vocabulary.isMastered(1)).toBe(true);
    expect(headwords(host)).toEqual(['absolute', 'academic']);
    expect([...host.querySelectorAll('.vocabulary-toolbar__groups button')].map(text)).toEqual([
      'To learn (2)',
      'Known (1)',
    ]);

    const known = buttonByText(host, 'Known (1)');
    await click(known);
    expect(known?.getAttribute('aria-pressed')).toBe('true');
    expect(headwords(host)).toEqual(['abandon']);
    const relearn = buttonByText(host, 'Learn again');
    expect(relearn?.getAttribute('aria-label')).toBe('Learn again: abandon');
    await click(relearn);
    expect(vocabulary.isMastered(1)).toBe(false);
    expect(text(host.querySelector('.practice-async-state--empty'))).toBe(
      'No known words yet. Mark words as known in “To learn”.',
    );
    // Without a search there is nothing to clear.
    expect(host.querySelector('.practice-async-state--empty button')).toBeNull();
    // The page only changes the reader's copy; the store sends it once it is synchronised.
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
  });

  it('searches words and Chinese meanings, and clears the search from the empty state', async () => {
    const host = await mountPage();

    await search(host, 'ABA');
    expect(headwords(host)).toEqual(['abandon']);
    await search(host, '放弃');
    expect(headwords(host)).toEqual(['abandon']);

    await search(host, 'zzz');
    const empty = host.querySelector('.practice-async-state--empty');
    expect(text(empty)).toContain('No matching results');
    await click(buttonByText(host, 'Clear search'));
    expect(host.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('');
    expect(headwords(host)).toEqual(['abandon', 'absolute', 'academic']);
  });

  it('pages through 40 words at a time', async () => {
    getVocabulary.mockResolvedValue({
      entries: Array.from({ length: 45 }, (_unused, index) => ({
        id: index + 1,
        headword: `word${String(index).padStart(2, '0')}`,
        definitionZh: `释义 ${index}`,
      })),
    });
    const host = await mountPage();
    const pages = host.querySelector<HTMLElement>('.vocabulary-word-list__pages');
    const status = () => text(host.querySelector('.vocabulary-word-list__status'));

    expect(headwords(host)).toHaveLength(40);
    expect(status()).toBe('1 / 2 · 45 words');
    expect(buttonByText(pages ?? host, 'Previous page')?.disabled).toBe(true);

    await click(buttonByText(pages ?? host, 'Next page'));
    expect(headwords(host)).toEqual(['word40', 'word41', 'word42', 'word43', 'word44']);
    expect(status()).toBe('2 / 2 · 45 words');
    expect(buttonByText(host, 'Next page')?.disabled).toBe(true);

    // A new search starts at the first page again.
    await search(host, 'word');
    expect(status()).toBe('1 / 2 · 45 words');
  });

  it('shows a failed load as an error with retry, never as an empty list', async () => {
    getVocabulary.mockRejectedValueOnce(new Error('学习服务请求失败（500）'));
    const host = await mountPage();

    const alert = host.querySelector('[role="alert"]');
    expect(text(alert)).toContain('Something went wrong. Try again.');
    expect(text(host)).not.toContain('学习服务请求失败');
    expect(host.querySelector('.vocabulary-word-list')).toBeNull();

    await click(buttonByText(host, 'Retry'));
    expect(getVocabulary).toHaveBeenCalledTimes(2);
    expect(headwords(host)).toEqual(['abandon', 'absolute', 'academic']);
  });

  it('turns the highlighting of the IELTS list on and off', async () => {
    const vocabulary = useVocabularyStore();
    const host = await mountPage();
    const toggle = host.querySelector<HTMLInputElement>('.vocabulary-highlight input');
    expect(toggle?.getAttribute('aria-label')).toBe('Highlight IELTS vocabulary while reading');
    expect(toggle?.checked).toBe(true);
    expect(
      [...(host.querySelector('.vocabulary-highlight__name')?.children ?? [])].map(text),
    ).toEqual(['IELTS vocabulary', '3 words']);

    await click(toggle);
    expect(vocabulary.ieltsEnabled).toBe(false);
  });

  it('speaks the language of the interface, also for a browser storage failure', async () => {
    const host = await mountPage('zh-CN');
    for (const words of ['我的词库', '阅读词库', '收录词汇', '掌握进度', '待学习 3', '已掌握 0']) {
      expect(text(host)).toContain(words);
    }
    expect(text(host.querySelector('.vocabulary-word-list__status'))).toBe('1 / 1 · 3 词');

    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    await click(buttonByText(host, '标熟'));
    expect(text(host.querySelector('.vocabulary-page__alert'))).toBe(
      '浏览器存储不可用，本次修改未能保存在当前浏览器中。',
    );
  });
});
