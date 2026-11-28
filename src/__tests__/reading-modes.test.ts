import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import ReadingParagraph from 'src/components/novel/ReadingParagraph.vue';
import { useReaderStore } from 'src/stores/reader';

let app: App;
let host: HTMLElement;
let reader: ReturnType<typeof useReaderStore>;
const wordClick = vi.fn();
const playSentence = vi.fn();

function mount(
  english = 'Hello, friend. Goodbye!',
  cues: unknown[] = [],
  source = '你好，朋友。再见！',
  activeCue: unknown = null,
) {
  const pinia = createPinia();
  setActivePinia(pinia);
  reader = useReaderStore();
  host = document.createElement('div');
  document.body.append(host);
  app = createApp(ReadingParagraph, {
    paragraph: {
      id: 'p1',
      text: source,
      selectedTranslationId: '',
      translations: [],
    },
    translationText: english,
    ieltsForms: new Set(['friend']),
    cues,
    activeCue,
    onWordClick: wordClick,
    onPlaySentence: playSentence,
  });
  app.use(pinia);
  app.mount(host);
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  app?.unmount();
  host?.remove();
});

describe('阅读模式与段落对照', () => {
  it('中英双语直接按段落上下显示，互换顺序后文本不丢失', async () => {
    mount();
    expect([...host.querySelectorAll<HTMLElement>('.reading-text')].map((p) => p.lang)).toEqual([
      'zh',
      'en',
    ]);
    reader.englishFirst = true;
    await nextTick();
    expect([...host.querySelectorAll<HTMLElement>('.reading-text')].map((p) => p.lang)).toEqual([
      'en',
      'zh',
    ]);
    expect(host.textContent).toContain('你好，朋友。再见！');
    expect(host.textContent).toContain('Goodbye!');
  });

  it('纯中文悬停句子时，在原文段落下方显示对应英文翻译', async () => {
    mount();
    reader.mode = 'chinese';
    await nextTick();
    expect(host.querySelector('.reading-text--en')).toBeNull();
    expect(host.textContent).toContain('你好，朋友。再见！');
    const sentence = host.querySelector<HTMLElement>('.reading-sentence');
    sentence?.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.reading-hover-translation')).not.toBeNull();
    expect(host.querySelector('.reading-hover-translation')?.textContent).toContain(
      'Hello, friend.',
    );
  });

  it('原文句数多于译文时，合译内容仍可对应到每个原文句子', async () => {
    mount('First sentence. Second and third.', [], '第一句。第二句。第三句。');
    reader.mode = 'chinese';
    await nextTick();
    const sentences = host.querySelectorAll<HTMLElement>('.reading-sentence');
    sentences[2]?.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.reading-hover-translation')?.textContent).toContain(
      'Second and third.',
    );
  });

  it('纯英文只显示英文译文，英文单词仍可点击查看单词卡', async () => {
    mount();
    reader.mode = 'english';
    await nextTick();
    expect(host.querySelector('.reading-text--zh')).toBeNull();
    expect(host.textContent).toContain('Hello, friend. Goodbye!');
    expect(host.querySelector('.learning-word--ielts')).toBeNull();
    reader.highlightVocabulary = true;
    await nextTick();
    expect(host.querySelector('.learning-word--ielts')?.textContent).toBe('friend');
    expect(host.querySelector('.learning-word:not(.learning-word--ielts)')?.textContent).toBe(
      'Hello',
    );
    const word = host.querySelector<HTMLButtonElement>('.learning-word');
    word?.click();
    expect(wordClick).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ word: 'Hello' }),
    );
  });

  it('纯英文悬停句子时，在英文段落下方显示对应中文翻译', async () => {
    mount();
    reader.mode = 'english';
    await nextTick();
    const sentence = host.querySelector<HTMLElement>('.reading-sentence');
    sentence?.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.reading-hover-translation')?.textContent).toContain('你好，朋友。');
  });

  it('播放时自动显示当前句的对应中文翻译并标记当前句', async () => {
    const cue = {
      id: 'cue-1',
      paragraphId: 'p1',
      ordinal: 0,
      text: 'Hello, friend.',
      targetStart: 0,
      targetEnd: 14,
      startMs: 0,
      endMs: 800,
    };
    mount('Hello, friend. Goodbye!', [cue], '你好，朋友。再见！', cue);
    reader.mode = 'english';
    await nextTick();
    expect(host.querySelector('.reading-active-translation')?.textContent).toContain(
      '你好，朋友。',
    );
    expect(host.querySelector('.reading-sentence--spoken')).not.toBeNull();
  });

  it('纯中文播放时自动显示当前句的英文翻译', async () => {
    const cue = {
      id: 'cue-1',
      paragraphId: 'p1',
      ordinal: 0,
      text: 'Hello, friend.',
      targetStart: 0,
      targetEnd: 14,
      startMs: 0,
      endMs: 800,
    };
    mount('Hello, friend. Goodbye!', [cue], '你好，朋友。再见！', cue);
    reader.mode = 'chinese';
    await nextTick();
    expect(host.querySelector('.reading-active-translation')?.textContent).toContain(
      'Hello, friend.',
    );
  });

  it('译文句数多于原文时，每个译文句子仍可对应到原文', async () => {
    mount('First sentence. Second sentence. Third sentence.', [], '第一句。第二句。');
    reader.mode = 'english';
    await nextTick();
    const sentences = host.querySelectorAll<HTMLElement>('.reading-sentence');
    sentences[2]?.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.reading-hover-translation')?.textContent).toContain('第二句。');
  });

  it('保留句子播放按钮，点击后播放对应 cue', () => {
    const cue = {
      id: 'cue-1',
      paragraphId: 'p1',
      ordinal: 0,
      text: 'Hello, friend.',
      targetStart: 0,
      targetEnd: 14,
      startMs: 0,
      endMs: 800,
    };
    mount('Hello, friend. Goodbye!', [cue]);
    const button = host.querySelector<HTMLButtonElement>('.sentence-audio-button');
    expect(button).not.toBeNull();
    button?.click();
    expect(playSentence).toHaveBeenCalledWith(cue);
  });

  it('双语模式悬停句子时显示紧凑的本句播放按钮', async () => {
    const cue = {
      id: 'cue-1',
      paragraphId: 'p1',
      ordinal: 0,
      text: 'Hello, friend.',
      targetStart: 0,
      targetEnd: 14,
      startMs: 0,
      endMs: 800,
    };
    mount('Hello, friend.', [cue]);
    host
      .querySelector<HTMLElement>('.reading-sentence')
      ?.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    await nextTick();
    const button = host.querySelector<HTMLButtonElement>('.reading-inline-audio');
    expect(button).not.toBeNull();
    button?.click();
    expect(playSentence).toHaveBeenCalledWith(cue);
  });

  it('悬停翻译行的播放按钮会播放对应 cue', async () => {
    const cue = {
      id: 'cue-1',
      paragraphId: 'p1',
      ordinal: 0,
      text: 'Hello, friend.',
      targetStart: 0,
      targetEnd: 14,
      startMs: 0,
      endMs: 800,
    };
    mount('Hello, friend. Goodbye!', [cue]);
    reader.mode = 'chinese';
    await nextTick();
    host
      .querySelector<HTMLElement>('.reading-sentence')
      ?.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.reading-hover-audio')).not.toBeNull();
    expect(host.querySelector('.reading-hover-audio--ready')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('.reading-hover-audio')?.click();
    expect(playSentence).toHaveBeenCalledWith(cue);
  });

  it('未翻译段落在英文模式不会泄露中文正文', async () => {
    mount('');
    reader.mode = 'english';
    await nextTick();
    expect(host.textContent).not.toContain('你好，朋友');
    expect(host.textContent).toContain('本段尚未翻译');
  });
});
