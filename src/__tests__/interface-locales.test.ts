import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import messages from 'src/i18n';
import { APP_LOCALES, isAppLocale } from 'src/constants/languages';

function leaves(value: object, prefix = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof entry === 'string' ? [[path, entry]] : Object.entries(leaves(entry, path));
    }),
  );
}

/** 一条消息里出现的占位符（去重）：复数消息 `'{count} word | {count} words'` 每个分支都会重复它们。 */
const placeholders = (value: string): string[] =>
  [...new Set(value.match(/\{\w+\}/g) ?? [])].sort();

describe('界面语言完整性', () => {
  it('注册九种语言，并拒绝未知的持久化值', () => {
    expect(APP_LOCALES).toEqual(
      expect.arrayContaining([
        'zh-CN',
        'zh-TW',
        'en-US',
        'ja-JP',
        'ko-KR',
        'de-DE',
        'fr-FR',
        'es-ES',
        'pt-BR',
      ]),
    );
    expect(Object.keys(messages).sort()).toEqual([...APP_LOCALES].sort());
    expect(isAppLocale('invalid')).toBe(false);
    for (const locale of APP_LOCALES) expect(isAppLocale(locale)).toBe(true);
  });

  it('每种语言提供相同消息键并保留插值参数', () => {
    const reference = leaves(messages['en-US']);
    for (const locale of APP_LOCALES) {
      const catalog = leaves(messages[locale]);
      expect(Object.keys(catalog).sort(), locale).toEqual(Object.keys(reference).sort());
      for (const [key, value] of Object.entries(catalog)) {
        expect(value.trim(), `${locale}:${key}`).not.toBe('');
        expect(placeholders(value), `${locale}:${key}`).toEqual(placeholders(reference[key]!));
      }
    }
  });

  it('切换语言后导航和全屏操作立即更新，不返回原始键名', () => {
    const i18n = createI18n({ legacy: false, locale: 'en-US', messages });
    expect(i18n.global.t('workbench.home')).toBe('Home');
    for (const locale of APP_LOCALES) {
      i18n.global.locale.value = locale;
      expect(i18n.global.t('workbench.home')).toBe(messages[locale].workbench.home);
      expect(i18n.global.t('workbench.fullscreen')).toBe(messages[locale].workbench.fullscreen);
    }
    i18n.global.locale.value = 'zh-CN';
    expect(i18n.global.t('workbench.home')).toBe('首页');
  });
});
