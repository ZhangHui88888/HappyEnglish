import type { Paragraph } from 'src/models/novel';
import type { AlignmentCandidate } from 'src/models/learning';
import type { AIModel } from 'src/services/ai/types/ai-model';
import type { AIServiceConfig } from 'src/services/ai/types/ai-service';
import { AIServiceFactory } from 'src/services/ai/ai-service-factory';

interface RawAlignment {
  paragraphId: string;
  targetText: string;
  sourceText: string;
  confidence: number;
}

function selectedEnglish(paragraph: Paragraph): string {
  return (
    paragraph.translations.find((item) => item.id === paragraph.selectedTranslationId)?.translation ?? ''
  ).trim();
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

function parseResponse(text: string): RawAlignment[] {
  const parsed = JSON.parse(stripCodeFence(text)) as unknown;
  if (!Array.isArray(parsed)) throw new Error('对齐模型未返回数组');
  return parsed.filter((item): item is RawAlignment => {
    if (!item || typeof item !== 'object') return false;
    const value = item as Record<string, unknown>;
    return (
      typeof value.paragraphId === 'string' &&
      typeof value.targetText === 'string' &&
      typeof value.sourceText === 'string' &&
      typeof value.confidence === 'number'
    );
  });
}

export function locateAlignmentCandidates(
  paragraphs: Paragraph[],
  raw: RawAlignment[],
): AlignmentCandidate[] {
  const byId = new Map(paragraphs.map((paragraph) => [paragraph.id, paragraph]));
  return raw.flatMap((item) => {
    const paragraph = byId.get(item.paragraphId);
    const target = paragraph ? selectedEnglish(paragraph) : '';
    if (!paragraph || !target || item.confidence < 0.75 || item.confidence > 1) return [];
    const targetStart = target.indexOf(item.targetText);
    const sourceStart = paragraph.text.indexOf(item.sourceText);
    if (targetStart < 0 || sourceStart < 0) return [];
    return [
      {
        paragraphId: paragraph.id,
        targetStart,
        targetEnd: targetStart + item.targetText.length,
        sourceStart,
        sourceEnd: sourceStart + item.sourceText.length,
        confidence: item.confidence,
      },
    ];
  });
}

function buildConfig(model: AIModel): AIServiceConfig {
  return {
    apiKey: model.apiKey,
    baseUrl: model.provider === 'gemini' ? undefined : model.baseUrl,
    model: model.model,
    temperature: 0.1,
    maxInputTokens: model.maxInputTokens || undefined,
    maxOutputTokens: model.maxOutputTokens || undefined,
    customHeaders: model.customHeaders,
    useCorsProxy: model.useCorsProxy,
  };
}

function batches(paragraphs: Paragraph[]): Paragraph[][] {
  const result: Paragraph[][] = [];
  let current: Paragraph[] = [];
  let size = 0;
  for (const paragraph of paragraphs) {
    const nextSize = paragraph.text.length + selectedEnglish(paragraph).length;
    if (current.length && size + nextSize > 10_000) {
      result.push(current);
      current = [];
      size = 0;
    }
    if (selectedEnglish(paragraph)) {
      current.push(paragraph);
      size += nextSize;
    }
  }
  if (current.length) result.push(current);
  return result;
}

export class AlignmentService {
  static async alignChapter(paragraphs: Paragraph[], model: AIModel): Promise<AlignmentCandidate[]> {
    const service = AIServiceFactory.getService(model.provider);
    const output: AlignmentCandidate[] = [];
    for (const batch of batches(paragraphs)) {
      const payload = batch.map((paragraph) => ({
        paragraphId: paragraph.id,
        source: paragraph.text,
        english: selectedEnglish(paragraph),
      }));
      const result = await service.generateText(buildConfig(model), {
        messages: [
          {
            role: 'system',
            content:
              '你负责学习用途的中英短语对齐。只返回 JSON 数组。每项必须包含 paragraphId、targetText（英文原文中的精确连续子串）、sourceText（中文原文中的精确连续子串）、confidence（0 到 1）。只输出置信度至少 0.75 的实义词或短语。冠词、助动词、无法直接对应的词不要输出。不要改写任何子串，不要添加释义。',
          },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      });
      output.push(...locateAlignmentCandidates(batch, parseResponse(result.text)));
    }
    return output;
  }
}
