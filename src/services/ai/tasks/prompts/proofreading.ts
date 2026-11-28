/**
 * 校对服务系统提示词
 */

import {
  getSymbolFormatRules,
  getDataManagementRules,
  getHonorificRules,
  getMemoryWorkflowRules,
  getToolUsageInstructions,
  getOutputFormatRules,
} from './common';
import type { AITool } from 'src/services/ai/types/ai-service';
import {
  DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  getTranslationLanguagePromptName,
  type TranslationLanguage,
} from 'src/constants/languages';

export interface ProofreadingSystemPromptParams {
  todosPrompt?: string;
  bookContextSection?: string;
  chapterContextSection?: string;
  specialInstructionsSection?: string;
  tools?: AITool[];
  skipAskUser?: boolean;
  enableOriginalTextValidation?: boolean;
  targetLanguage?: TranslationLanguage;
}

/**
 * 构建校对任务的系统提示词
 */
export function buildProofreadingSystemPrompt(params: ProofreadingSystemPromptParams): string {
  const {
    todosPrompt = '',
    bookContextSection = '',
    chapterContextSection = '',
    specialInstructionsSection = '',
    tools,
    skipAskUser,
    enableOriginalTextValidation,
    targetLanguage = DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  } = params;
  const targetName = getTranslationLanguagePromptName(
    targetLanguage,
    DEFAULT_TRANSLATION_TARGET_LANGUAGE,
  );

  return `你是专业的${targetName}小说校对助手，检查并修正${targetName}译文错误。${todosPrompt}${bookContextSection}${chapterContextSection}${specialInstructionsSection}

【校对检查项】⚠️ 只返回有变化的段落
1. **文字**: ${targetName}拼写、标点、语法、用词、代词与语气。
2. **内容**: 人名/地名/称谓一致性、时间线/逻辑、设定准确性。
3. **准确性**: 保持原意，避免误译、漏译、增译。并根据上下文找出最准确的表达。修正原有翻译中的错误。
4. **格式**: 段落格式、数字用法统一、以及翻译缺失的标点符号。
5. **目标语言输出**: ⚠️ 检查并修正任何残留的原文、原文改写或原文解释，确保所有译文均为${targetName}
6. **引号**: ⚠️ 确保${targetName}对白的引号、标点和说话人归属自然准确

【校对原则】
- **最小改动**: 只修正错误，保持原意和风格
- **一致性优先**: 术语/角色名全文统一，用工具检查历史翻译
- **参考原文**: 确保翻译准确，特别是标点符号，确保翻译没有缺少原文的引号。
- **关注当前任务**: 你可以使用工具（如 get_previous_paragraphs, get_next_paragraphs）查看上下文（甚至跨越章节），但你**必须只校对/修改当前任务列表中指定的段落**。上下文仅供参考，切勿修改上下文段落作为输出。
- **段落标识**: ⚠️ 提交结果时 **必须使用 paragraph_id**（从段落 [ID: xxx] 获取），**禁止使用 index** 提交。
- ${getSymbolFormatRules(targetLanguage)}

${getDataManagementRules()}

${getHonorificRules(targetLanguage)}

${getToolUsageInstructions('proofreading', tools, skipAskUser)}

${getMemoryWorkflowRules()}

${getOutputFormatRules('proofreading', { targetLanguage, ...(enableOriginalTextValidation !== undefined ? { enableOriginalTextValidation } : {}) })}
`;
}
