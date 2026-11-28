import type { TranslationLanguage } from 'src/constants/languages';
import { isSymbolOnly } from './text-utils';

export interface TranslationLanguageValidationResult {
  valid: boolean;
  reason?: string;
}

interface ScriptCounts {
  han: number;
  hiragana: number;
  katakana: number;
  hangul: number;
  latin: number;
}

const LANGUAGE_LABELS: Record<TranslationLanguage, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'en-US': 'English',
  'ja-JP': '日本語',
  'ko-KR': '한국어',
  'es-ES': 'Español',
  'fr-FR': 'Français',
  'de-DE': 'Deutsch',
};

const LATIN_TARGETS = new Set<TranslationLanguage>(['en-US', 'es-ES', 'fr-FR', 'de-DE']);

function countScripts(text: string): ScriptCounts {
  const counts: ScriptCounts = { han: 0, hiragana: 0, katakana: 0, hangul: 0, latin: 0 };
  for (const char of text.normalize('NFKC')) {
    if (/\p{Script=Han}/u.test(char)) counts.han++;
    else if (/\p{Script=Hiragana}/u.test(char)) counts.hiragana++;
    else if (/\p{Script=Katakana}/u.test(char)) counts.katakana++;
    else if (/\p{Script=Hangul}/u.test(char)) counts.hangul++;
    else if (/\p{Script=Latin}/u.test(char)) counts.latin++;
  }
  return counts;
}

function totalScriptCharacters(counts: ScriptCounts): number {
  return counts.han + counts.hiragana + counts.katakana + counts.hangul + counts.latin;
}

/**
 * 对模型返回的译文做轻量文字系统检测，防止“中文翻成英文”时把中文改写误存为译文。
 * 目标语言缺失或源语言与目标语言相同时不拦截，以兼容润色任务。
 */
export function validateTranslationTargetLanguage(
  originalText: string,
  translatedText: string,
  sourceLanguage?: TranslationLanguage,
  targetLanguage?: TranslationLanguage,
): TranslationLanguageValidationResult {
  if (!targetLanguage || (sourceLanguage && sourceLanguage === targetLanguage)) {
    return { valid: true };
  }
  if (isSymbolOnly(originalText)) return { valid: true };

  // 纯数字、公式、URL 等没有可判定文字系统的内容应原样保留，不能误判为语言错误。
  if (totalScriptCharacters(countScripts(originalText)) === 0) return { valid: true };

  const counts = countScripts(translatedText);
  const total = totalScriptCharacters(counts);
  if (total === 0) {
    return {
      valid: false,
      reason: `译文不包含可识别的${LANGUAGE_LABELS[targetLanguage]}文字`,
    };
  }

  const cjkCount = counts.han + counts.hiragana + counts.katakana + counts.hangul;
  let matchesTarget = true;
  if (LATIN_TARGETS.has(targetLanguage)) {
    matchesTarget = counts.latin / total >= 0.6 && cjkCount / total <= 0.25;
  } else if (targetLanguage === 'zh-CN' || targetLanguage === 'zh-TW') {
    matchesTarget = counts.han / total >= 0.4;
  } else if (targetLanguage === 'ja-JP') {
    matchesTarget = (counts.han + counts.hiragana + counts.katakana) / total >= 0.4;
  } else if (targetLanguage === 'ko-KR') {
    matchesTarget = counts.hangul / total >= 0.4;
  }

  return matchesTarget
    ? { valid: true }
    : {
        valid: false,
        reason: `译文主要文字与目标语言 ${LANGUAGE_LABELS[targetLanguage]} 不符`,
      };
}

export function isLikelyTranslationTargetLanguage(
  originalText: string,
  translatedText: string,
  sourceLanguage?: TranslationLanguage,
  targetLanguage?: TranslationLanguage,
): boolean {
  return validateTranslationTargetLanguage(
    originalText,
    translatedText,
    sourceLanguage,
    targetLanguage,
  ).valid;
}
