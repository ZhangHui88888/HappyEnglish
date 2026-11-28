import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import { createPinia } from 'pinia';
import ReadingParagraph from 'src/components/novel/ReadingParagraph.vue';
import { useReaderStore } from 'src/stores/reader';
import { splitReadingSentences } from 'src/utils/reading-sentences';
import type { SentenceCue } from 'src/models/learning';

const translation =
  '“I’m from the north.” Jiang Chen lied offhandedly. Naturally, he didn’t believe this babe could actually see through his secrets. Shanghai? This was Shanghai? What a dump.';
const cues: SentenceCue[] = splitReadingSentences(translation, 'en').map((sentence, ordinal) => ({
  id: `cue-${ordinal}`,
  paragraphId: 'p1',
  ordinal,
  text: sentence.text,
  targetStart: sentence.start,
  targetEnd: sentence.end,
  startMs: ordinal * 1000,
  endMs: (ordinal + 1) * 1000,
}));

let app: App | undefined;
let host: HTMLElement;

afterEach(() => {
  app?.unmount();
  host?.remove();
});

describe('多句段落的逐句播放', () => {
  it.each(['english', 'bilingual'] as const)(
    '%s 模式中每个按钮只播放所在句子，不被段落最后一句覆盖',
    async (mode) => {
      const pinia = createPinia();
      const reader = useReaderStore(pinia);
      reader.mode = mode;
      const playSentence = vi.fn();
      host = document.createElement('div');
      document.body.append(host);
      app = createApp(ReadingParagraph, {
        paragraph: {
          id: 'p1',
          text: '“我来自北方。”江晨随口撒谎。她看不穿他的秘密。上海？这是上海？真是个破地方。',
          selectedTranslationId: '',
          translations: [],
        },
        translationText: translation,
        ieltsForms: new Set<string>(),
        cues,
        onPlaySentence: playSentence,
      });
      app.use(pinia);
      app.mount(host);
      await nextTick();

      const buttons = host.querySelectorAll<HTMLButtonElement>('.sentence-audio-button');
      expect(buttons).toHaveLength(cues.length);
      buttons.forEach((button, index) => {
        button.click();
        expect(playSentence).toHaveBeenLastCalledWith(cues[index]);
        expect(button.getAttribute('aria-label')).toBe(`播放句子：${cues[index]!.text}`);
      });
      expect(playSentence).toHaveBeenCalledTimes(cues.length);
    },
  );
});
