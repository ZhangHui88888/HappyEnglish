/**
 * 应用界面与翻译任务共用的语言定义。
 * 翻译语言使用明确的区域代码，既便于持久化，也避免把界面语言和翻译方向混为一谈。
 */
export const APP_LOCALES = [
  'zh-CN',
  'en-US',
  'zh-TW',
  'ja-JP',
  'ko-KR',
  'de-DE',
  'fr-FR',
  'es-ES',
  'pt-BR',
] as const;

export type AppLocale = (typeof APP_LOCALES)[number];

export const APP_LOCALE_LABELS: Record<AppLocale, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'en-US': 'English',
  'ja-JP': '日本語',
  'ko-KR': '한국어',
  'de-DE': 'Deutsch',
  'fr-FR': 'Français',
  'es-ES': 'Español',
  'pt-BR': 'Português (Brasil)',
};

export const DEFAULT_APP_LOCALE: AppLocale = 'zh-CN';

export const TRANSLATION_LANGUAGES = [
  { code: 'zh-CN', nativeName: '简体中文', promptName: 'Simplified Chinese' },
  { code: 'zh-TW', nativeName: '繁體中文', promptName: 'Traditional Chinese' },
  { code: 'en-US', nativeName: 'English', promptName: 'English' },
  { code: 'ja-JP', nativeName: '日本語', promptName: 'Japanese' },
  { code: 'ko-KR', nativeName: '한국어', promptName: 'Korean' },
  { code: 'es-ES', nativeName: 'Español', promptName: 'Spanish' },
  { code: 'fr-FR', nativeName: 'Français', promptName: 'French' },
  { code: 'de-DE', nativeName: 'Deutsch', promptName: 'German' },
] as const;

export type TranslationLanguage = (typeof TRANSLATION_LANGUAGES)[number]['code'];

export const DEFAULT_TRANSLATION_SOURCE_LANGUAGE: TranslationLanguage = 'zh-CN';
export const DEFAULT_TRANSLATION_TARGET_LANGUAGE: TranslationLanguage = 'en-US';

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (APP_LOCALES as readonly string[]).includes(value);
}

export function isTranslationLanguage(value: unknown): value is TranslationLanguage {
  return (
    typeof value === 'string' && TRANSLATION_LANGUAGES.some((language) => language.code === value)
  );
}

export function getTranslationLanguagePromptName(
  language: TranslationLanguage | undefined,
  fallback: TranslationLanguage,
): string {
  const code = language ?? fallback;
  return (
    TRANSLATION_LANGUAGES.find((item) => item.code === code)?.promptName ??
    TRANSLATION_LANGUAGES.find((item) => item.code === fallback)!.promptName
  );
}
