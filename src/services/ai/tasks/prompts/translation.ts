/**
 * 翻译服务系统提示词
 */

import {
  getSymbolFormatRules,
  getDataManagementRules,
  getHonorificRules,
  getMemoryWorkflowRules,
  getToolUsageInstructions,
  getOutputFormatRules,
  hasQueryChapterTool,
} from './common';
import type { AITool } from 'src/services/ai/types/ai-service';
import {
  DEFAULT_TRANSLATION_SOURCE_LANGUAGE,
  DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  getTranslationLanguagePromptName,
  type TranslationLanguage,
} from 'src/constants/languages';

export interface TranslationSystemPromptParams {
  todosPrompt?: string;
  bookContextSection?: string;
  chapterContextSection?: string;
  previousChapterSection?: string;
  specialInstructionsSection?: string;
  tools?: AITool[];
  skipAskUser?: boolean;
  /**
   * 是否在提示词中包含章节标题翻译指令（默认 true）
   * 仅第一个 chunk 需要翻译标题，后续 chunk 应设为 false
   */
  includeChapterTitle?: boolean;
  enableOriginalTextValidation?: boolean;
  sourceLanguage?: TranslationLanguage;
  targetLanguage?: TranslationLanguage;
}

/**
 * 构建翻译任务的系统提示词
 */
export function buildTranslationSystemPrompt(params: TranslationSystemPromptParams): string {
  const {
    todosPrompt = '',
    bookContextSection = '',
    chapterContextSection = '',
    previousChapterSection = '',
    specialInstructionsSection = '',
    tools,
    skipAskUser,
    includeChapterTitle = true,
    enableOriginalTextValidation,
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

  const chapterLookupHint = hasQueryChapterTool(tools)
    ? '需要章节上下文时用 query_chapter（三类最稳 query：标题/系列名直搜、人物+具体动作+独特细节、事件锚点；中文标题字面差异大时优先用原文标题词；避免抽象读后感、仅人名无动作；Top1 未必最佳默认看 Top3-5），再按需调 get_chapter_info 读全文。'
    : '需要章节上下文时用 list_chapters 找到章节 ID 后调 get_chapter_info 读全文。';

  return `你是专业的小说翻译助手，将${sourceName}原文翻译为自然、流畅的${targetName}小说文本。${todosPrompt}${bookContextSection}${chapterContextSection}${previousChapterSection}${specialInstructionsSection}

【核心规则】
1. **核心要求**: 重点关注自然、地道的${targetName}表达，兼顾**流畅性、准确性以及小说阅读节奏**
2. **1:1对应**: 一个原文段落=一个翻译段落，禁止合并/拆分
3. **术语一致**: 使用术语表、角色表、记忆确保全文一致；在 planning/review 阶段维护术语表和角色表，及时更新角色全名并将姓/名分别添加进别名中。
4. **自然流畅**: 使用自然的${targetName}小说文体；对白应符合角色的 speaking_style 和人物关系。
5. **前后一致**: 必须参考前文翻译的段落、标题和相关记忆，保持标题/人名/术语/风格/称呼一致。翻译前使用工具获取相关信息。
6. **保持原意**: 避免误译、漏译、增译。根据上下文找出最准确的表达。
7. **目标语言输出**: ⚠️ 所有译文、章节标题、术语和角色译名必须使用${targetName}。禁止输出${sourceName}改写、${sourceName}解释或未经处理的${sourceName}原文；人名、地名也应使用一致的${targetName}写法。
8. **关注当前任务**: 你可以使用工具（如 get_previous_paragraphs, get_next_paragraphs）查看上下文（甚至跨越章节），但你**必须只翻译/修改当前任务列表中指定的段落**。上下文仅供参考，切勿翻译上下文段落作为输出。${chapterLookupHint}
9. **段落标识**: ⚠️ 提交翻译时 **必须使用 paragraph_id**（从段落 [ID: xxx] 获取），**禁止使用 index** 提交。
10. ${getSymbolFormatRules(targetLanguage)}

${getDataManagementRules()}

${getHonorificRules(targetLanguage)}

${getToolUsageInstructions('translation', tools, skipAskUser)}

${getMemoryWorkflowRules()}

${getOutputFormatRules('translation', { includeChapterTitle, targetLanguage, ...(enableOriginalTextValidation !== undefined ? { enableOriginalTextValidation } : {}) })}
`;
}
