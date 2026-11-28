import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { getLearningChapter } from '../../server/learning-service';
import { useVocabularyStore } from 'src/stores/vocabulary';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
  query.mockReset();
});

describe('章节词条与掌握状态的接口契约', () => {
  it('将 PostgreSQL BIGINT 字符串转成数字，掌握后排除原词和全部词形', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    query.mockResolvedValueOnce({
      rows: [
        { entry_id: '42', headword: 'eye', forms: ['eyes', 'eyed'], tags: ['ielts'] },
        { entry_id: '43', headword: 'beauty', forms: ['beauties'], tags: ['ielts'] },
      ],
    });
    query.mockResolvedValueOnce({ rows: [] });
    const chapter = await getLearningChapter('chapter-1');
    expect(chapter.vocabulary[0]?.entryId).toBe(42);
    const store = useVocabularyStore();
    expect(store.highlightForms(chapter.vocabulary).has('eyes')).toBe(true);
    store.setMastered(42, true);
    expect([...store.highlightForms(chapter.vocabulary)]).toEqual(['beauty', 'beauties']);
    store.setMastered(42, false);
    expect(store.highlightForms(chapter.vocabulary).has('eyes')).toBe(true);
  });
});
