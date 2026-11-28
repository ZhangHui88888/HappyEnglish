import { describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import WordCardPopover from 'src/components/novel/WordCardPopover.vue';
import messages from 'src/i18n';
import { PracticeApi } from 'src/services/practice-api';
import { useVocabularyStore } from 'src/stores/vocabulary';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('primevue/popover', () => ({
  default: defineComponent({
    setup(_, { slots }) {
      return () => h('div', slots.default?.());
    },
  }),
}));

describe('词卡掌握联动', () => {
  it('词形词卡标记同一词条，更新共享高亮并允许撤销', async () => {
    localStorage.clear();
    vi.mocked(PracticeApi.getWordStates).mockResolvedValue({ states: [] });
    const pinia = createPinia();
    const store = useVocabularyStore(pinia);
    const words = [{ entryId: 42, headword: 'eye', forms: ['eyes'], isIelts: true }];
    const host = document.createElement('div');
    const app = createApp(WordCardPopover, {
      entry: {
        id: 42,
        headword: 'eye',
        matchedForm: 'eyes',
        partsOfSpeech: ['n'],
        tags: ['ielts', 'cet4'],
        isIelts: true,
        audio: [],
      },
      context: {
        word: 'eyes',
        paragraphId: 'p1',
        targetStart: 0,
        targetEnd: 4,
        sentenceText: 'eyes',
      },
      loading: false,
    });
    app
      .use(pinia)
      .use(createI18n({ legacy: false, locale: 'zh-CN', messages }))
      .mount(host);
    try {
      const button = host.querySelector<HTMLButtonElement>('.word-card__mastery')!;
      button.click();
      await nextTick();
      expect(store.isMastered(42)).toBe(true);
      expect(store.highlightForms(words).size).toBe(0);
      expect(button.getAttribute('aria-pressed')).toBe('true');
      button.click();
      await nextTick();
      expect(store.highlightForms(words).has('eyes')).toBe(true);
      expect(button.getAttribute('aria-pressed')).toBe('false');
      expect(PracticeApi.setMastery).not.toHaveBeenCalled();
    } finally {
      app.unmount();
      localStorage.clear();
    }
  });
});
