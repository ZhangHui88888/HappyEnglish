import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useVocabularyStore } from 'src/stores/vocabulary';

const words = [
  { entryId: 1, headword: 'swallow', forms: ['swallowed', 'swallowing'], isIelts: true },
  { entryId: 2, headword: 'beauty', forms: ['beauties'], isIelts: true },
];
beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});
describe('词库掌握状态', () => {
  it('掌握后排除词元及变形，重新加载仍有效，移回待学习恢复高亮', () => {
    const store = useVocabularyStore();
    expect(store.highlightForms(words).has('swallowed')).toBe(true);
    store.setMastered(1, true);
    expect([...store.highlightForms(words)]).toEqual(['beauty', 'beauties']);
    setActivePinia(createPinia());
    const restored = useVocabularyStore();
    expect(restored.isMastered(1)).toBe(true);
    restored.setMastered(1, false);
    expect(restored.highlightForms(words).has('swallowed')).toBe(true);
  });
  it('取消雅思词库后不高亮，重新选择保留掌握状态', () => {
    const store = useVocabularyStore();
    store.setMastered(1, true);
    store.ieltsEnabled = false;
    expect(store.highlightForms(words).size).toBe(0);
    store.ieltsEnabled = true;
    expect([...store.highlightForms(words)]).toEqual(['beauty', 'beauties']);
  });
});
