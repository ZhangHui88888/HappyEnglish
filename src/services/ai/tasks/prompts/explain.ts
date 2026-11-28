/**
 * 解释服务提示词
 */

/**
 * 构建解释任务的用户提示词
 * @param selectedText 选中的文本
 */
export function buildExplainPrompt(selectedText: string): string {
  return `请简短精要地解释以下文本的含义、表达方式和文化背景，以及它和这本书的关联或意义：\n\n${selectedText}`;
}

