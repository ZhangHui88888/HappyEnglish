import { describe, expect, it, vi } from 'vitest';
import type { LearnerWordItem, PagedResult } from 'src/models/practice';
import {
  activeFilterCount,
  emptyMistakeFilters,
  mistakeQuery,
} from 'src/pages/practice-page/mistakes/mistake-filters';
import {
  WORD_LIST_PAGE_SIZE,
  usePagedWords,
  type WordPageLoader,
} from 'src/pages/practice-page/mistakes/usePagedWords';
import { useWordSelection } from 'src/pages/practice-page/mistakes/useWordSelection';
import {
  groupByDate,
  localDateValue,
  meaningOf,
  phoneticOf,
} from 'src/pages/practice-page/mistakes/word-list-format';
import { makeLearnerState } from './practice-fixtures';
import { flushPromises } from './practice-test-utils';

function item(wordKey: string, overrides: Partial<LearnerWordItem> = {}): LearnerWordItem {
  return {
    wordKey,
    headword: wordKey,
    definition: `n. ${wordKey}`,
    state: makeLearnerState({ wordKey }),
    ...overrides,
  };
}

const words = (from: number, count: number): LearnerWordItem[] =>
  Array.from({ length: count }, (_unused, index) => item(`w${from + index}`));

const page = (items: LearnerWordItem[], total: number): PagedResult<LearnerWordItem> => ({
  items,
  total,
  page: 1,
  pageSize: WORD_LIST_PAGE_SIZE,
});

const keysOf = (list: { items: readonly LearnerWordItem[] }): string[] =>
  list.items.map((entry) => entry.wordKey);

describe('mistake filters', () => {
  it('sends nothing for empty filters', () => {
    expect(mistakeQuery(emptyMistakeFilters())).toEqual({});
    expect(activeFilterCount(emptyMistakeFilters())).toBe(0);
  });

  it('sends exactly the filters in use', () => {
    const filters = {
      q: '  aban ',
      from: '2026-11-01',
      to: '2026-11-27',
      bookId: 7,
      chapters: [{ id: 71, position: 2 }],
      mode: 'recall' as const,
      minWrong: 3,
    };
    expect(mistakeQuery(filters)).toEqual({
      q: 'aban',
      bookId: 7,
      chapterId: 71,
      mode: 'recall',
      minWrong: 3,
      from: '2026-11-01',
      to: '2026-11-27',
    });
    // The search text is not counted, a book and its chapter count once.
    expect(activeFilterCount(filters)).toBe(5);
  });

  it('ignores a chapter without a book and a zero minimum', () => {
    const filters = { ...emptyMistakeFilters(), chapters: [{ id: 71, position: 2 }], minWrong: 0 };
    expect(mistakeQuery(filters)).toEqual({});
  });
});

describe('word list format', () => {
  it('groups by the day of the last mistake in the order the days appear', () => {
    const items = [
      item('a', { lastWrongDate: '2026-11-27' }),
      item('b', { lastWrongDate: '2026-11-26' }),
      item('c', { lastWrongDate: '2026-11-27' }),
      item('d'),
    ];
    expect(
      groupByDate(items).map((group) => [group.date, group.items.map((entry) => entry.wordKey)]),
    ).toEqual([
      ['2026-11-27', ['a', 'c']],
      ['2026-11-26', ['b']],
      ['', ['d']],
    ]);
  });

  it('picks the IPA of the accent and falls back to the other one', () => {
    const both = { phoneticUk: '/uk/', phoneticUs: '/us/' };
    expect(phoneticOf(both, 'en-GB')).toBe('/uk/');
    expect(phoneticOf(both, 'en-US')).toBe('/us/');
    expect(phoneticOf({ phoneticUk: '/uk/' }, 'en-US')).toBe('/uk/');
    expect(phoneticOf({}, 'en-GB')).toBe('');
  });

  it('shows the short meaning, else the first line of the definition', () => {
    expect(meaningOf({ shortDefinition: { pos: 'n.', text: '苹果' }, definition: '' })).toBe(
      'n. 苹果',
    );
    expect(meaningOf({ shortDefinition: { pos: '', text: '霍格沃茨' }, definition: '' })).toBe(
      '霍格沃茨',
    );
    expect(meaningOf({ definition: 'n. 河流\nv. 流动' })).toBe('n. 河流');
    expect(meaningOf({ definition: '' })).toBe('');
  });

  it('reads a local date as local midnight', () => {
    const date = localDateValue('2026-11-27');
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([
      2026, 10, 27, 0,
    ]);
    expect(Number.isNaN(localDateValue('bad').getTime())).toBe(true);
  });
});

describe('usePagedWords', () => {
  it('loads the first page, then appends the next one', async () => {
    const load = vi.fn<WordPageLoader>((pageNumber) =>
      Promise.resolve(page(pageNumber === 1 ? words(0, 50) : words(50, 10), 60)),
    );
    const list = usePagedWords(load);
    expect(list.loading).toBe(true);
    await flushPromises();

    expect(load).toHaveBeenCalledWith(1, 50);
    expect(list.items).toHaveLength(50);
    expect(list.total).toBe(60);
    expect(list.hasMore).toBe(true);

    await list.loadMore();
    expect(load).toHaveBeenLastCalledWith(2, 50);
    expect(list.items).toHaveLength(60);
    expect(list.hasMore).toBe(false);
  });

  it('never skips rows after discarding some and drops duplicates', async () => {
    const server = words(0, 60);
    const load = vi.fn<WordPageLoader>((pageNumber, size) => {
      const start = (pageNumber - 1) * size;
      return Promise.resolve(page(server.slice(start, start + size), server.length));
    });
    const list = usePagedWords(load);
    await flushPromises();

    const dropped = keysOf(list).slice(0, 10);
    server.splice(0, 10);
    list.discard(dropped);
    expect(list.items).toHaveLength(40);
    expect(list.total).toBe(50);

    await list.loadMore();
    // 40 rows are left, so the first unseen row (the 41st) is on page 1 of the shifted list.
    expect(load).toHaveBeenLastCalledWith(1, 50);
    expect(keysOf(list)).toEqual(server.map((entry) => entry.wordKey));
    expect(list.hasMore).toBe(false);
  });

  it('loads the first page again when every loaded row is gone but the server has more', async () => {
    const server = words(0, 70);
    const load = vi.fn<WordPageLoader>((pageNumber, size) => {
      const start = (pageNumber - 1) * size;
      return Promise.resolve(page(server.slice(start, start + size), server.length));
    });
    const list = usePagedWords(load);
    await flushPromises();

    const dropped = keysOf(list);
    server.splice(0, 50);
    list.discard(dropped);
    expect(list.loading).toBe(true);
    await flushPromises();

    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith(1, 50);
    expect(keysOf(list)).toEqual(server.map((entry) => entry.wordKey));
    expect(list.total).toBe(20);
    expect(list.hasMore).toBe(false);
  });

  it('stays empty without a request when the server has nothing left', async () => {
    const load = vi.fn<WordPageLoader>(() => Promise.resolve(page(words(0, 2), 2)));
    const list = usePagedWords(load);
    await flushPromises();

    list.discard(['w0', 'w1']);
    await flushPromises();

    expect(load).toHaveBeenCalledOnce();
    expect(list.items).toEqual([]);
    expect(list.total).toBe(0);
    expect(list.loading).toBe(false);
  });

  it('stops when a later page brings nothing new', async () => {
    const load = vi.fn<WordPageLoader>(() => Promise.resolve(page(words(0, 50), 80)));
    const list = usePagedWords(load);
    await flushPromises();
    await list.loadMore();
    expect(list.items).toHaveLength(50);
    expect(list.hasMore).toBe(false);
  });

  it('keeps a failed "load more" apart from the list and retries it', async () => {
    const load = vi
      .fn<WordPageLoader>()
      .mockResolvedValueOnce(page(words(0, 50), 51))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page(words(50, 1), 51));
    const list = usePagedWords(load);
    await flushPromises();

    await list.loadMore();
    expect(list.moreError).toBeInstanceOf(Error);
    expect(list.error).toBeUndefined();
    expect(list.items).toHaveLength(50);

    await list.loadMore();
    expect(list.moreError).toBeUndefined();
    expect(list.items).toHaveLength(51);
  });

  it('drops the answer of a "load more" that a reload overtook', async () => {
    let releaseMore: (result: PagedResult<LearnerWordItem>) => void = () => undefined;
    const load = vi
      .fn<WordPageLoader>()
      .mockResolvedValueOnce(page(words(0, 50), 60))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          releaseMore = resolve;
        }),
      )
      .mockResolvedValueOnce(page([item('fresh')], 1));
    const list = usePagedWords(load);
    await flushPromises();

    const more = list.loadMore();
    expect(list.loadingMore).toBe(true);
    await list.reload();
    releaseMore(page(words(50, 10), 60));
    await more;

    expect(keysOf(list)).toEqual(['fresh']);
    expect(list.loadingMore).toBe(false);
    expect(list.hasMore).toBe(false);
  });
});

describe('useWordSelection', () => {
  it('keeps the checked words in list order and toggles all', async () => {
    const list = usePagedWords(() => Promise.resolve(page(words(0, 3), 3)));
    await flushPromises();
    const selection = useWordSelection(list);

    selection.setSelected('w2', true);
    selection.setSelected('w0', true);
    expect(selection.keys).toEqual(['w0', 'w2']);
    expect(selection.someSelected).toBe(true);
    expect(selection.allSelected).toBe(false);

    selection.toggleAll();
    expect(selection.keys).toEqual(['w0', 'w1', 'w2']);
    expect(selection.allSelected).toBe(true);
    expect(selection.someSelected).toBe(false);

    selection.toggleAll();
    expect(selection.keys).toEqual([]);
  });

  it('forgets rows that left the list and flags selections over the session limit', async () => {
    const list = usePagedWords(() => Promise.resolve(page(words(0, 501), 501)));
    await flushPromises();
    const selection = useWordSelection(list);

    selection.toggleAll();
    expect(selection.tooMany).toBe(true);
    list.discard(['w0']);
    expect(selection.keys).toHaveLength(500);
    expect(selection.isSelected('w1')).toBe(true);
    expect(selection.tooMany).toBe(false);

    selection.setSelected('w1', false);
    expect(selection.isSelected('w1')).toBe(false);
    selection.clear();
    expect(selection.keys).toEqual([]);
  });
});
