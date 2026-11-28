import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { useReaderStore } from 'src/stores/reader';
import { getAutomaticPronunciationAccent } from 'src/utils/dictionary-audio';

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe('点击单词发音偏好', () => {
  it('默认使用英式，并持久化用户选择的英式或美式发音', async () => {
    const reader = useReaderStore();
    expect(reader.wordPronunciation).toBe('en-GB');

    reader.wordPronunciation = 'en-US';
    await nextTick();
    expect(
      JSON.parse(localStorage.getItem('happyenglish-reading-preferences') ?? '{}'),
    ).toMatchObject({ wordPronunciation: 'en-US' });

    setActivePinia(createPinia());
    expect(useReaderStore().wordPronunciation).toBe('en-US');
  });

  it('旧版关闭偏好迁移为默认英式发音', () => {
    localStorage.setItem(
      'happyenglish-reading-preferences',
      JSON.stringify({ wordPronunciation: 'off' }),
    );
    setActivePinia(createPinia());
    expect(useReaderStore().wordPronunciation).toBe('en-GB');
  });

  it('英式和美式按所选口音播放实际点击词形', () => {
    expect(getAutomaticPronunciationAccent('en-GB')).toBe('en-GB');
    expect(getAutomaticPronunciationAccent('en-US')).toBe('en-US');
  });
});
