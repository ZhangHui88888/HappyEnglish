import { createHash } from 'node:crypto';
import type { Paragraph } from '../../../src/models/novel';
import { sentenceTokens } from '../../../src/shared/sentence-diff';
import { selectedTranslation } from '../../text-learning';
import { hasSpeakableText, paragraphSentences } from './sentence-builder';

/** 章节的英文在哪一侧：target = 段落选中的译文，source = 段落原文。 */
export type EnglishSide = 'target' | 'source';

export interface MaterialSentenceInput {
  en: string;
  zh: string;
  paragraphKey?: string;
}

/** 一个段落的英文和另一侧的文本（存进 text_zh，段落级）。 */
export interface ParagraphUnit {
  key: string;
  en: string;
  zh: string;
}

const CONTENT_HASH_VERSION = 'listening-content-v1';
const BLANK_LINES = /\n\s*\n/;

/** 章节里有英文的段落；英文里没有字母或数字的段落不进材料。 */
export function chapterParagraphUnits(paragraphs: Paragraph[], side: EnglishSide): ParagraphUnit[] {
  return paragraphs.flatMap((paragraph) => {
    const translation = selectedTranslation(paragraph)?.text ?? '';
    const source = paragraph.text ?? '';
    const en = side === 'target' ? translation : source;
    const zh = side === 'target' ? source : translation;
    return hasSpeakableText(en) ? [{ key: paragraph.id, en, zh: zh.trim() }] : [];
  });
}

/** 逐段切句；同一段的句子共用 paragraphKey 和段落级的 text_zh。 */
export function unitSentences(units: ParagraphUnit[]): MaterialSentenceInput[] {
  return units.flatMap((unit) =>
    paragraphSentences(unit.en).map((en) => ({ en, zh: unit.zh, paragraphKey: unit.key })),
  );
}

/** 粘贴的英文：空行分段（段号 '1'、'2'…），段内照常切句；没有原文对照。 */
export function customTextSentences(text: string): MaterialSentenceInput[] {
  const blocks = text
    .split(BLANK_LINES)
    .map((block) => block.trim())
    .filter(Boolean);
  return unitSentences(
    blocks.map((block, index) => ({ key: String(index + 1), en: block, zh: '' })),
  );
}

/** 材料内容的指纹：章节按段落（段落 id、英文、原文），其余按句子。 */
export function contentHash(rows: string[][]): string {
  return createHash('sha256')
    .update(JSON.stringify([CONTENT_HASH_VERSION, rows]))
    .digest('hex');
}

export function sentencesContentHash(sentences: MaterialSentenceInput[]): string {
  return contentHash(
    sentences.map((sentence) => [sentence.paragraphKey ?? '', sentence.en, sentence.zh]),
  );
}

export function totalWords(sentences: MaterialSentenceInput[]): number {
  return sentences.reduce((total, sentence) => total + sentenceTokens(sentence.en).length, 0);
}
