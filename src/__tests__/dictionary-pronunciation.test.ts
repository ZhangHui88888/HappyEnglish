import { describe, expect, it } from 'vitest';
import {
  normalizePronunciationWord,
  pronunciationVoice,
} from '../../server/dictionary-pronunciation-service';

describe('点击词形发音', () => {
  it('保留实际点击的屈折词形，不回退成词元', () => {
    expect(normalizePronunciationWord('arched')).toBe('arched');
    expect(normalizePronunciationWord('swallowed')).toBe('swallowed');
    expect(normalizePronunciationWord('Chen’s')).toBe("Chen's");
  });

  it('拒绝句子或路径字符进入音频缓存路径', () => {
    expect(() => normalizePronunciationWord('arch again')).toThrow();
    expect(() => normalizePronunciationWord('../arch')).toThrow();
  });

  it('英式点击发音使用 Emma，美式保持 Sarah', () => {
    expect(pronunciationVoice('en-GB')).toBe('bf_emma');
    expect(pronunciationVoice('en-US')).toBe('af_sarah');
  });
});
