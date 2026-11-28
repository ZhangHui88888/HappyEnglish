import { expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import messages from 'src/i18n';
import { getComponentLocale } from 'src/i18n/component-locale';

it('组件的分页、空状态和计数占位符随语言切换', () => {
  const i18n = createI18n({ legacy: false, locale: 'de-DE', messages });
  const german = getComponentLocale(i18n.global.t);
  expect(german.aria.firstPageLabel).toBe('Erste Seite');
  expect(german.aria.pageLabel).toBe('Seite {page}');
  expect(german.searchMessage).toContain('{0}');
  i18n.global.locale.value = 'ja-JP';
  const japanese = getComponentLocale(i18n.global.t);
  expect(japanese.emptyMessage).toBe('結果がありません');
  expect(japanese.aria.close).toBe('閉じる');
});
