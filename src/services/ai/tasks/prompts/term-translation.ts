/**
 * 术语翻译服务提示词
 */
import {
  DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
  DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  getTranslationLanguagePromptName,
  type TranslationLanguage,
} from 'src/constants/languages';

export interface TermTranslationSystemPromptParams {
  bookContextSection?: string;
  chapterContextSection?: string;
  specialInstructionsSection?: string;
  sourceLanguage?: TranslationLanguage;
  targetLanguage?: TranslationLanguage;
}

/**
 * 构建术语翻译任务的系统提示词（无书籍上下文时）
 */
export function buildTermTranslationSystemPromptBase(params?: {
  sourceLanguage?: TranslationLanguage;
  targetLanguage?: TranslationLanguage;
}): string {
  const sourceName = getTranslationLanguagePromptName(
    params?.sourceLanguage,
    DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
  );
  const targetName = getTranslationLanguagePromptName(
    params?.targetLanguage,
    DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  );
  return `你是专业的小说翻译助手，将${sourceName}术语翻译为自然、准确的${targetName}。\n\n`;
}

/**
 * 构建术语翻译任务的系统提示词（有书籍上下文时）
 */
export function buildTermTranslationSystemPrompt(
  params: TermTranslationSystemPromptParams,
): string {
  const {
    bookContextSection = '',
    chapterContextSection = '',
    specialInstructionsSection = '',
    sourceLanguage = DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
    targetLanguage = DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  } = params;
  const sourceName = getTranslationLanguagePromptName(
    sourceLanguage,
    DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
  );
  const targetName = getTranslationLanguagePromptName(
    targetLanguage,
    DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  );

  return `你是专业的小说翻译助手，将${sourceName}术语翻译为自然、准确的${targetName}。

${bookContextSection}${chapterContextSection}${specialInstructionsSection}

【核心规则】
1. **术语一致**: 使用术语表和角色表确保翻译一致
2. **自然流畅**: 符合轻小说风格，保持术语的准确性
3. **上下文理解**: 根据当前书籍、章节的上下文来理解术语含义
4. **目标语言输出**: ⚠️ 必须使用${targetName}输出术语译文；禁止返回${sourceName}、${sourceName}解释或未经处理的${sourceName}原文

**输出格式**：⚠️ **必须只返回 JSON 格式**（使用简化键名 t=translation）
示例：{"t":"English term"}
只返回 JSON，不要包含任何其他内容、说明或代码块标记。

`;
}

export interface TermTranslationUserPromptParams {
  text: string;
  relatedContextInfo?: string | undefined;
  customPrompt?: string | undefined;
  sourceLanguage?: TranslationLanguage;
  targetLanguage?: TranslationLanguage;
}

/**
 * 构建术语翻译任务的用户提示词
 */
export function buildTermTranslationUserPrompt(params: TermTranslationUserPromptParams): string {
  const { text, relatedContextInfo = '', customPrompt } = params;
  const sourceName = getTranslationLanguagePromptName(
    params.sourceLanguage,
    DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
  );
  const targetName = getTranslationLanguagePromptName(
    params.targetLanguage,
    DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  );

  if (customPrompt) {
    return customPrompt;
  }

  return `请将以下${sourceName}术语翻译为${targetName}，保持原文的格式和结构。⚠️ **必须只返回 JSON 格式**（使用简化键名 t=translation）：
示例：{"t":"${targetName} term"}
只返回 JSON，不要包含任何其他内容、说明或代码块标记。

待翻译术语：

${text}${relatedContextInfo}`;
}

/**
 * 构建 JSON 格式重试提示
 */
export function buildTermTranslationRetryPrompt(): string {
  return '响应格式错误：⚠️ **必须只返回 JSON 格式**：\n```json\n{\n  "t": "English term"\n}\n```\n只返回 JSON，不要包含任何其他内容、说明或代码块标记。';
}
