import { describe, expect, test } from 'bun:test';
import {
  isLikelyTranslationTargetLanguage,
  validateTranslationTargetLanguage,
} from 'src/utils/translation-language-validation';

describe('translation-language-validation', () => {
  test('中文翻译为英文时拒绝中文改写', () => {
    const result = validateTranslationTargetLanguage(
      '我一直对这个问题持怀疑态度。',
      '我一直对这个问题抱有怀疑态度。',
      'zh-CN',
      'en-US',
    );

    expect(result.valid).toBe(false);
    expect(result.reason).toContain('English');
  });

  test('中文翻译为英文时接受英文译文', () => {
    expect(
      isLikelyTranslationTargetLanguage(
        '我一直对这个问题持怀疑态度。',
        'I have always been skeptical about this question.',
        'zh-CN',
        'en-US',
      ),
    ).toBe(true);
  });

  test('英文译文允许少量中文专名', () => {
    expect(
      isLikelyTranslationTargetLanguage(
        '林默走进了房间。',
        'Lin Mo (林默) walked into the room.',
        'zh-CN',
        'en-US',
      ),
    ).toBe(true);
  });

  test('纯符号段落不做语言拦截', () => {
    expect(isLikelyTranslationTargetLanguage('***', '***', 'zh-CN', 'en-US')).toBe(true);
  });

  test('纯数字或公式段落不做语言拦截', () => {
    expect(isLikelyTranslationTargetLanguage('2026-09-16', '2026-09-16', 'zh-CN', 'en-US')).toBe(
      true,
    );
  });

  test('同语润色不做目标语言拦截', () => {
    expect(
      isLikelyTranslationTargetLanguage('原始句子', '改写后的句子', 'zh-CN', 'zh-CN'),
    ).toBe(true);
  });
});
