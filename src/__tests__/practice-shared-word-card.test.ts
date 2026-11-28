import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import WordCardPopover from 'src/components/novel/WordCardPopover.vue';
import type { DictionaryEntry, WordSelectionContext } from 'src/models/learning';
import { PracticeApi } from 'src/services/practice-api';
import { flushPromises, mountPractice } from './practice-test-utils';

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

const entry: DictionaryEntry = {
  id: 7,
  headword: 'abolish',
  matchedForm: 'abolished',
  phoneticUk: "ә'bɒliʃ",
  phoneticUs: '/əˈbɑɫɪʃ/',
  definitionZh: 'vt. 废除, 取消\n[法] 废止',
  partsOfSpeech: ['vt'],
  tags: ['ielts'],
  isIelts: true,
  audio: [],
};

const contextFor = (word: string): WordSelectionContext => ({
  word,
  paragraphId: 'p1',
  targetStart: 0,
  targetEnd: word.length,
  sentenceText: `${word} long ago.`,
});

let unmount: (() => void) | undefined;

function mountCard(props: Record<string, unknown>, locale?: string): HTMLElement {
  const mounted = mountPractice(WordCardPopover, { props, ...(locale ? { locale } : {}) });
  unmount = mounted.unmount;
  return mounted.host;
}

const textOf = (card: HTMLElement, selector: string): string | undefined =>
  card.querySelector(selector)?.textContent?.trim();

beforeEach(() => {
  vi.mocked(PracticeApi.getWordStates).mockReset().mockResolvedValue({ states: [] });
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
  vi.restoreAllMocks();
});

describe('word card with the shared dictionary format', () => {
  it('renders an entry without a selection context', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const playAudio = vi.fn();

    const card = mountCard({ entry, loading: false, onPlayAudio: playAudio });
    await flushPromises();

    expect(textOf(card, '.word-card__header strong')).toBe('abolish');
    expect(card.querySelector('.word-card__header div span')).toBeNull();
    expect(card.querySelector('.word-card__context')).toBeNull();
    const buttons = card.querySelectorAll<HTMLButtonElement>('.word-card__pronunciations button');
    expect(buttons[0]?.textContent).toContain('/əˈbɒliʃ/');
    expect(buttons[1]?.textContent).toContain('/əˈbɑɫɪʃ/');
    expect(buttons[0]?.getAttribute('aria-label')).toContain('abolish');
    expect(textOf(card, '.word-card__definition')).toBe('废除, 取消\n[法] 废止');

    buttons[1]?.click();
    expect(playAudio).toHaveBeenCalledWith('abolish', 'en-US');
    expect(warn).not.toHaveBeenCalled();
  });

  it('still shows the clicked word form and its headword in the reader', () => {
    const playAudio = vi.fn();
    const card = mountCard({
      entry,
      context: { ...contextFor('Abolished'), sourceText: '早已废除。' },
      loading: false,
      onPlayAudio: playAudio,
    });

    expect(textOf(card, '.word-card__header strong')).toBe('Abolished');
    expect(textOf(card, '.word-card__header div span')).toBe('→ abolish');
    expect(textOf(card, '.word-card__context p')).toBe('早已废除。');

    card.querySelector<HTMLButtonElement>('.word-card__pronunciations button')?.click();
    expect(playAudio).toHaveBeenCalledWith('Abolished', 'en-GB');
  });

  it('hides the headword hint when the clicked word is the headword', () => {
    const card = mountCard({ entry, context: contextFor('Abolish'), loading: false });

    expect(textOf(card, '.word-card__header strong')).toBe('Abolish');
    expect(card.querySelector('.word-card__header div span')).toBeNull();
  });

  it('keeps part-of-speech prefixes that the entry does not list', () => {
    const card = mountCard({
      entry: { ...entry, definitionZh: 'vt. 废除\ninterj. 好啦', partsOfSpeech: ['vt'] },
      loading: false,
    });

    expect(textOf(card, '.word-card__definition')).toBe('废除\ninterj. 好啦');
  });

  it('shows a placeholder instead of an empty definition', () => {
    const { definitionZh: _definition, ...bare } = entry;
    const card = mountCard({ entry: bare, loading: false });

    expect(textOf(card, '.word-card__definition')).toBe('No definition available');
  });

  it('renders the not-found state without a context', () => {
    const card = mountCard({ entry: null, loading: false });

    expect(textOf(card, '.word-card__state strong')).toBe('');
    expect(textOf(card, '.word-card__state span')).not.toBe('');
  });

  it('names the looked-up word when the dictionary has no entry', () => {
    const card = mountCard({ entry: null, word: 'Quidditch', loading: false });

    expect(textOf(card, '.word-card__state strong')).toBe('Quidditch');
    expect(textOf(card, '.word-card__state span')).toBe(
      'This word is not in the local dictionary, so no definition is guessed.',
    );
  });

  it('uses the looked-up word without a context, with the headword when they differ', () => {
    const playAudio = vi.fn();
    const card = mountCard({ entry, word: 'abolished', loading: false, onPlayAudio: playAudio });

    expect(textOf(card, '.word-card__header strong')).toBe('abolished');
    expect(textOf(card, '.word-card__header div span')).toBe('→ abolish');
    card.querySelector<HTMLButtonElement>('.word-card__pronunciations button')?.click();
    expect(playAudio).toHaveBeenCalledWith('abolished', 'en-GB');
  });

  it('prefers the reader selection over the word prop', () => {
    const card = mountCard({ entry, context: contextFor('Abolish'), word: 'x', loading: false });

    expect(textOf(card, '.word-card__header strong')).toBe('Abolish');
  });

  it('shows the loading and error states', () => {
    const loading = mountCard({ entry: null, loading: true });
    expect(textOf(loading, '.word-card__state span')).toBe('Reading the local dictionary…');
    unmount?.();

    const failed = mountCard({ entry: null, loading: false, error: 'lookup failed' });
    expect(textOf(failed, '.word-card__error')).toBe('lookup failed');
  });

  it('renders every text of the card in Chinese without missing keys', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const card = mountCard(
      {
        entry: { ...entry, audio: [{ accent: 'en-GB', voiceId: 'v', status: 'failed' }] },
        context: { ...contextFor('abolished'), sourceText: '废除' },
        loading: false,
      },
      'zh-CN',
    );
    await flushPromises();

    expect(textOf(card, '.word-card__ielts')).toBe('IELTS');
    expect(textOf(card, '.word-card__context small')).toBe('对应原文');
    expect(textOf(card, '.word-card__hint')).toBe('部分发音生成失败');
    expect(card.querySelector('.word-card__pronunciations button')?.getAttribute('title')).toBe(
      '播放 abolished 的英式发音',
    );
    expect(textOf(card, '.word-card__mastery')).toBe('标熟');
    expect(textOf(card, '.word-card__favorite')).toBe('加入生词本');
    expect(warn.mock.calls.filter(([message]) => String(message).includes('[intlify]'))).toEqual(
      [],
    );
  });
});
