import { createHash, randomUUID } from 'node:crypto';
import type { Paragraph } from '../src/models/novel';
import type { LearningChapterData, WordAlignment } from '../src/models/learning';
import { getPool, withTransaction } from './database';
import { prepareChapterVocabulary } from './dictionary-service';
import { selectedTranslation, splitEnglishSentences } from './text-learning';

export interface AlignmentInput {
  paragraphId: string;
  targetStart: number;
  targetEnd: number;
  sourceStart: number;
  sourceEnd: number;
  confidence: number;
}

function hashTranslation(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function validateAlignment(
  paragraph: Paragraph,
  input: AlignmentInput,
): WordAlignment | null {
  const translation = selectedTranslation(paragraph);
  if (!translation || input.confidence < 0.75 || input.confidence > 1) return null;
  if (
    !Number.isInteger(input.targetStart) ||
    !Number.isInteger(input.targetEnd) ||
    !Number.isInteger(input.sourceStart) ||
    !Number.isInteger(input.sourceEnd) ||
    input.targetStart < 0 ||
    input.targetEnd <= input.targetStart ||
    input.targetEnd > translation.text.length ||
    input.sourceStart < 0 ||
    input.sourceEnd <= input.sourceStart ||
    input.sourceEnd > paragraph.text.length
  ) {
    return null;
  }
  const targetText = translation.text.slice(input.targetStart, input.targetEnd);
  const sourceText = paragraph.text.slice(input.sourceStart, input.sourceEnd);
  if (!targetText.trim() || !sourceText.trim()) return null;
  return {
    id: randomUUID(),
    paragraphId: paragraph.id,
    translationId: translation.id,
    targetStart: input.targetStart,
    targetEnd: input.targetEnd,
    targetText,
    sourceStart: input.sourceStart,
    sourceEnd: input.sourceEnd,
    sourceText,
    confidence: input.confidence,
  };
}

async function loadChapter(bookId: string, chapterId: string): Promise<Paragraph[]> {
  const result = await getPool().query<{ content: Paragraph[] }>(
    'SELECT content FROM chapter_contents WHERE chapter_id = $1 AND book_id = $2',
    [chapterId, bookId],
  );
  const content = result.rows[0]?.content;
  if (!content) throw new Error('章节不存在或不属于当前书籍');
  return content;
}

export async function prepareLearningChapter(
  bookId: string,
  chapterId: string,
  inputs: AlignmentInput[] = [],
): Promise<{
  chapterId: string;
  sentenceCount: number;
  alignmentCount: number;
  vocabularyCount: number;
}> {
  const paragraphs = await loadChapter(bookId, chapterId);
  const paragraphById = new Map(paragraphs.map((paragraph) => [paragraph.id, paragraph]));
  const validated = inputs
    .map((input) => {
      const paragraph = paragraphById.get(input.paragraphId);
      return paragraph ? validateAlignment(paragraph, input) : null;
    })
    .filter((item): item is WordAlignment => item !== null);

  const sentenceCount = await withTransaction(async (client) => {
    await client.query('DELETE FROM translation_sentences WHERE chapter_id = $1', [chapterId]);
    await client.query('DELETE FROM word_alignments WHERE chapter_id = $1', [chapterId]);
    let count = 0;
    for (const paragraph of paragraphs) {
      const translation = selectedTranslation(paragraph);
      if (!translation) continue;
      const translationHash = hashTranslation(translation.text);
      const sentences = splitEnglishSentences(translation.text);
      for (let index = 0; index < sentences.length; index++) {
        const sentence = sentences[index]!;
        await client.query(
          `INSERT INTO translation_sentences(
             id, book_id, chapter_id, paragraph_id, translation_id, translation_hash,
             ordinal, sentence_text, target_start, target_end
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            randomUUID(),
            bookId,
            chapterId,
            paragraph.id,
            translation.id,
            translationHash,
            index,
            sentence.text,
            sentence.start,
            sentence.end,
          ],
        );
        count++;
      }
    }
    for (const alignment of validated) {
      const paragraph = paragraphById.get(alignment.paragraphId)!;
      const translation = selectedTranslation(paragraph)!;
      await client.query(
        `INSERT INTO word_alignments(
           id, book_id, chapter_id, paragraph_id, translation_id, translation_hash,
           target_start, target_end, target_text, source_start, source_end, source_text, confidence
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          alignment.id,
          bookId,
          chapterId,
          alignment.paragraphId,
          alignment.translationId,
          hashTranslation(translation.text),
          alignment.targetStart,
          alignment.targetEnd,
          alignment.targetText,
          alignment.sourceStart,
          alignment.sourceEnd,
          alignment.sourceText,
          alignment.confidence,
        ],
      );
    }
    return count;
  });

  const vocabulary = await prepareChapterVocabulary(
    bookId,
    chapterId,
    paragraphs.map((paragraph) => selectedTranslation(paragraph)?.text ?? '').filter(Boolean),
  );
  return {
    chapterId,
    sentenceCount,
    alignmentCount: validated.length,
    vocabularyCount: vocabulary.matched,
  };
}

export async function getLearningChapter(chapterId: string): Promise<LearningChapterData> {
  const [result, vocabularyResult, contentResult] = await Promise.all([
    getPool().query<{
      id: string;
      paragraph_id: string;
      translation_id: string;
      target_start: number;
      target_end: number;
      target_text: string;
      source_start: number;
      source_end: number;
      source_text: string;
      confidence: string;
      translation_hash: string;
    }>(
      `SELECT id, paragraph_id, translation_id, target_start, target_end, target_text,
            source_start, source_end, source_text, confidence, translation_hash
       FROM word_alignments WHERE chapter_id = $1 ORDER BY paragraph_id, target_start`,
      [chapterId],
    ),
    getPool().query<{
      entry_id: string;
      headword: string;
      forms: string[];
      tags: string[];
    }>(
      `SELECT e.id AS entry_id, e.headword, e.tags,
              array_remove(array_agg(DISTINCT f.form), NULL) AS forms
         FROM chapter_vocabulary cv
         JOIN dictionary_entries e ON e.id = cv.entry_id
         LEFT JOIN dictionary_forms f ON f.entry_id = e.id
        WHERE cv.chapter_id = $1
        GROUP BY e.id, e.headword, e.tags
        ORDER BY e.headword`,
      [chapterId],
    ),
    getPool().query<{ content: Paragraph[] }>(
      'SELECT content FROM chapter_contents WHERE chapter_id = $1',
      [chapterId],
    ),
  ]);
  const currentHashes = new Map(
    (contentResult.rows[0]?.content ?? []).flatMap((paragraph) => {
      const translation = selectedTranslation(paragraph);
      return translation ? [[paragraph.id, hashTranslation(translation.text)] as const] : [];
    }),
  );
  return {
    chapterId,
    alignments: result.rows
      .filter((row) => currentHashes.get(row.paragraph_id) === row.translation_hash)
      .map((row) => ({
        id: row.id,
        paragraphId: row.paragraph_id,
        translationId: row.translation_id,
        targetStart: row.target_start,
        targetEnd: row.target_end,
        targetText: row.target_text,
        sourceStart: row.source_start,
        sourceEnd: row.source_end,
        sourceText: row.source_text,
        confidence: Number(row.confidence),
      })),
    vocabulary: vocabularyResult.rows.map((row) => ({
      entryId: Number(row.entry_id),
      headword: row.headword,
      forms: Array.from(new Set([row.headword, ...(row.forms ?? [])])),
      isIelts: (row.tags ?? []).some((tag) => tag.toLowerCase().includes('ielts')),
    })),
  };
}
