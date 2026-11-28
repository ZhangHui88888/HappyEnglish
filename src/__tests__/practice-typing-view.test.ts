import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PracticeTypingView from 'src/pages/practice-page/views/PracticeTypingView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { CUSTOM_TYPING_STORAGE_KEY } from 'src/services/practice/typing/custom-words';
import { makeSession } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

vi.mock('src/components/practice/PracticeChapterPicker.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'ChapterPickerStub',
      emits: ['update:bookId', 'update:chapters'],
      setup(_props, { emit }) {
        const pick = (): void => {
          emit('update:bookId', 7);
          emit('update:chapters', [{ id: 70, position: 3 }]);
        };
        return () => h('button', { class: 'chapter-picker-stub', onClick: pick }, 'chapter');
      },
    }),
  };
});

vi.mock('src/components/practice/PracticeMaterialPicker.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'MaterialPickerStub',
      emits: ['update:materialId'],
      setup(_props, { emit }) {
        const pick = (): void => emit('update:materialId', 12);
        return () => h('button', { class: 'material-picker-stub', onClick: pick }, 'material');
      },
    }),
  };
});

let mounted: MountedPractice | undefined;
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.mocked(PracticeApi.listSessions).mockReset();
  vi.mocked(PracticeApi.listSessions).mockResolvedValue({ sessions: [] });
  window.sessionStorage.clear();
  warn = vi.spyOn(console, 'warn');
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  warn.mockRestore();
});

async function mountView(): Promise<MountedPractice> {
  mounted = mountPractice(PracticeTypingView, { route: { path: '/practice/typing' } });
  await flushPromises();
  return mounted;
}

const host = (): HTMLElement => {
  if (!mounted) throw new Error('not mounted');
  return mounted.host;
};

function radio(value: string): HTMLInputElement {
  const input = host().querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`);
  if (!input) throw new Error(`no radio ${value}`);
  return input;
}

function startButton(): HTMLButtonElement {
  const button = [
    ...host().querySelectorAll<HTMLButtonElement>('.typing-start__actions button'),
  ][0];
  if (!button) throw new Error('no start button');
  return button;
}

async function choose(value: string): Promise<void> {
  radio(value).click();
  await flushPromises();
}

const pushedUrls = (): unknown[] => mounted?.push.mock.calls.map((call) => call[0]) ?? [];

function typingRun(
  id: number,
  mode: string,
  meta: Record<string, unknown>,
  title = 'Mistake words',
): ReturnType<typeof makeSession> {
  return makeSession({ id, kind: 'typing', mode, title, localDate: '2026-11-27', meta });
}

describe('PracticeTypingView: choosing a run', () => {
  it('starts with the mistake words in the normal mode', async () => {
    await mountView();
    expect(radio('errors').checked).toBe(true);
    expect(radio('normal').checked).toBe(true);
    expect(host().textContent).toContain('Up to 100 random words from your mistake book.');
    startButton().click();
    expect(pushedUrls()).toEqual(['/practice/session/typing?source=errors&mode=normal']);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('[intlify]');
  });

  it('opens the game with the chosen mode', async () => {
    await mountView();
    await choose('game');
    startButton().click();
    expect(pushedUrls()).toEqual(['/practice/session/typing?source=errors&mode=game']);
  });

  it('needs a book and a chapter before a chapter run can start', async () => {
    await mountView();
    await choose('chapter');
    expect(startButton().disabled).toBe(true);
    host().querySelector<HTMLButtonElement>('.chapter-picker-stub')?.click();
    await flushPromises();
    expect(startButton().disabled).toBe(false);
    startButton().click();
    expect(pushedUrls()).toEqual([
      '/practice/session/typing?source=chapter&mode=normal&book=7&chapter=70',
    ]);
  });

  it('needs a listening material before a material run can start', async () => {
    await mountView();
    await choose('material');
    await choose('game');
    expect(startButton().disabled).toBe(true);
    host().querySelector<HTMLButtonElement>('.material-picker-stub')?.click();
    await flushPromises();
    startButton().click();
    expect(pushedUrls()).toEqual([
      '/practice/session/typing?source=material&mode=game&material=12',
    ]);
  });

  it('keeps custom words in sessionStorage and counts the usable entries', async () => {
    await mountView();
    await choose('custom');
    expect(startButton().disabled).toBe(true);
    const box = host().querySelector<HTMLTextAreaElement>('textarea');
    if (!box) throw new Error('no text box');
    box.value = 'apple\t苹果\nriver\n\n';
    box.dispatchEvent(new Event('input'));
    await flushPromises();
    expect(window.sessionStorage.getItem(CUSTOM_TYPING_STORAGE_KEY)).toBe('apple\t苹果\nriver\n\n');
    expect(host().textContent).toContain('2 entries');
    startButton().click();
    expect(pushedUrls()).toEqual(['/practice/session/typing?source=custom&mode=normal']);
  });

  it('shows the custom words kept from earlier in this tab', async () => {
    window.sessionStorage.setItem(CUSTOM_TYPING_STORAGE_KEY, 'one\ntwo\nthree');
    await mountView();
    await choose('custom');
    expect(host().querySelector<HTMLTextAreaElement>('textarea')?.value).toBe('one\ntwo\nthree');
    expect(host().textContent).toContain('3 entries');
    expect(startButton().disabled).toBe(false);
  });
});

describe('PracticeTypingView: recent runs', () => {
  it('asks for the last 20 typing runs and lists speed, accuracy, date and mode', async () => {
    vi.mocked(PracticeApi.listSessions).mockResolvedValue({
      sessions: [
        typingRun(2, 'game', { wpm: 41, accuracy: 0.9312, score: 380, level: 2 }, 'Story time'),
        typingRun(1, 'normal', { wpm: 28, accuracy: 0.97 }),
      ],
    });
    await mountView();
    expect(PracticeApi.listSessions).toHaveBeenCalledWith({ kind: 'typing', limit: 20 });
    const rows = [...host().querySelectorAll('.typing-history__row')].map((row) =>
      [...row.querySelectorAll('span')].map((span) => span.textContent?.trim()).join(' | '),
    );
    expect(rows).toEqual([
      'Story time | Nov 27, 2026 · Word rain | 41 WPM | 93.1% | 380 points',
      'Mistake words | Nov 27, 2026 · Normal | 28 WPM | 97%',
    ]);
    expect(host().textContent).toContain('Best speed: 41 WPM');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('[intlify]');
  });

  it('shows a dash for a number the run did not store, never a made-up 0', async () => {
    vi.mocked(PracticeApi.listSessions).mockResolvedValue({
      sessions: [typingRun(4, 'normal', { wpm: 41 }), typingRun(5, 'normal', { accuracy: 0.5 })],
    });
    await mountView();
    const rows = [...host().querySelectorAll('.typing-history__row')].map((row) =>
      [...row.querySelectorAll('span')].map((span) => span.textContent?.trim()).slice(2),
    );
    expect(rows).toEqual([
      ['41 WPM', '—'],
      ['—', '50%'],
    ]);
  });

  it('names runs in the current UI language from their stored source', async () => {
    const chapter = {
      type: 'chapter',
      bookId: 181,
      builtinKey: 'ielts',
      bookTitle: 'IELTS',
      chapterId: 70,
      chapterPosition: 1,
    };
    vi.mocked(PracticeApi.listSessions).mockResolvedValue({
      sessions: [
        typingRun(6, 'normal', { wpm: 30, source: { type: 'custom' } }, '自定义单词'),
        typingRun(7, 'normal', { wpm: 30, source: chapter }, '雅思词汇 · 第 1 章'),
        typingRun(8, 'normal', { wpm: 30, source: { type: 'errors' } }, '错词'),
        typingRun(9, 'normal', { wpm: 30 }, '自定义单词'),
      ],
    });
    await mountView();
    const titles = [...host().querySelectorAll('.typing-history__row')].map((row) =>
      row.querySelector('span')?.textContent?.trim(),
    );
    // The last run was stored before sources were kept: it keeps its stored title.
    expect(titles).toEqual([
      'Custom words',
      'IELTS vocabulary · Chapter 1',
      'Mistake words',
      '自定义单词',
    ]);
  });

  it('shows the loading state while the runs load', async () => {
    vi.mocked(PracticeApi.listSessions).mockReturnValue(new Promise(() => undefined));
    await mountView();
    expect(host().querySelector('.typing-history')?.textContent).toContain('Loading…');
  });

  it('explains an empty history', async () => {
    await mountView();
    expect(host().textContent).toContain('No typing runs yet. Finished runs appear here.');
  });

  it('shows a failed request as an error with a retry, never as empty', async () => {
    vi.mocked(PracticeApi.listSessions)
      .mockRejectedValueOnce(new ApiError('down', 0, 'network'))
      .mockResolvedValueOnce({ sessions: [typingRun(3, 'normal', { wpm: 33, accuracy: 1 })] });
    await mountView();
    const history = host().querySelector('.typing-history');
    expect(history?.querySelector('[role="alert"]')).not.toBeNull();
    expect(history?.textContent).not.toContain('No typing runs yet');
    history?.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    await flushPromises();
    expect(PracticeApi.listSessions).toHaveBeenCalledTimes(2);
    expect(host().querySelectorAll('.typing-history__row')).toHaveLength(1);
  });

  it('renders in another UI language without missing messages', async () => {
    vi.mocked(PracticeApi.listSessions).mockResolvedValue({
      sessions: [typingRun(4, 'game', { wpm: 20, accuracy: 0.5, score: 90 })],
    });
    mounted = mountPractice(PracticeTypingView, {
      route: { path: '/practice/typing' },
      locale: 'zh-CN',
    });
    await flushPromises();
    expect(host().textContent).toContain('单词雨');
    expect(host().textContent).toContain('90 分');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('[intlify]');
  });
});
