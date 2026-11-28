import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { Novel, Paragraph } from '../src/models/novel';
import type { AudiobookManifest, MediaStatus } from '../src/models/learning';
import { getPool, withTransaction } from './database';
import { buildNarrationSegments, translationSourceHash } from './text-learning';
import { wakeMediaJobWorker } from './media-job-worker';

interface SegmentRow {
  id: string;
  book_id: string;
  chapter_id: string;
  source_hash: string;
  voice_id: string;
  speed: string;
  ordinal: number;
  segment_text: string;
  file_path: string | null;
  duration_ms: number | null;
  status: MediaStatus;
  error: string | null;
}

function validateVoice(value: string | undefined): string {
  const voice = value?.trim() || 'bf_emma';
  if (!/^[a-z]{2}_[a-z0-9_]+$/i.test(voice)) throw new Error('听书声线格式不正确');
  return voice;
}

function validateSpeed(value: number | undefined): number {
  const speed = value ?? 0.95;
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) {
    throw new Error('听书合成速度必须在 0.5 至 2.0 之间');
  }
  return Number(speed.toFixed(2));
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

function currentChapterPriority(ordinal: number): number {
  if (ordinal === 0) return 10;
  if (ordinal <= 2) return 20 + ordinal;
  return 40 + ordinal;
}

async function enqueueSegments(
  client: PoolClient,
  options: { bookId: string; chapterId: string; voiceId: string; speed: number },
  paragraphs: Paragraph[],
  priorityForOrdinal: (ordinal: number) => number,
  limit?: number,
): Promise<string> {
  const sourceHash = translationSourceHash(paragraphs);
  const drafts = buildNarrationSegments(paragraphs).slice(0, limit);
  for (const draft of drafts) {
    const result = await client.query<{ id: string; status: MediaStatus }>(
      `INSERT INTO audiobook_segments(
         id, book_id, chapter_id, source_hash, voice_id, speed, ordinal, segment_text
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (chapter_id, source_hash, voice_id, speed, ordinal)
       DO UPDATE SET segment_text = EXCLUDED.segment_text
       RETURNING id, status`,
      [
        randomUUID(),
        options.bookId,
        options.chapterId,
        sourceHash,
        options.voiceId,
        options.speed,
        draft.ordinal,
        draft.text,
      ],
    );
    const segment = result.rows[0]!;
    if (segment.status === 'ready' || segment.status === 'processing') continue;
    await client.query(
      `UPDATE audiobook_segments SET status = 'pending', error = NULL, updated_at = NOW()
        WHERE id = $1`,
      [segment.id],
    );
    const existingJob = await client.query(
      `SELECT 1 FROM media_jobs
        WHERE job_type = 'audiobook'
          AND status IN ('pending','processing')
          AND payload->>'segmentId' = $1`,
      [segment.id],
    );
    if (existingJob.rowCount) continue;
    await client.query(
      `INSERT INTO media_jobs(id, job_type, priority, payload)
       VALUES ($1, 'audiobook', $2, $3::jsonb)`,
      [
        randomUUID(),
        priorityForOrdinal(draft.ordinal),
        JSON.stringify({ segmentId: segment.id, sentences: draft.sentences }),
      ],
    );
  }
  return sourceHash;
}

async function findNextTranslatedChapter(
  bookId: string,
  chapterId: string,
): Promise<{ chapterId: string; paragraphs: Paragraph[] } | null> {
  const bookResult = await getPool().query<{ book_data: Novel }>(
    'SELECT book_data FROM books WHERE id = $1',
    [bookId],
  );
  const chapterIds = (bookResult.rows[0]?.book_data.volumes ?? []).flatMap((volume) =>
    (volume.chapters ?? []).map((chapter) => chapter.id),
  );
  const currentIndex = chapterIds.indexOf(chapterId);
  for (const candidateId of chapterIds.slice(currentIndex + 1)) {
    const result = await getPool().query<{ content: Paragraph[] }>(
      'SELECT content FROM chapter_contents WHERE chapter_id = $1 AND book_id = $2',
      [candidateId, bookId],
    );
    const paragraphs = result.rows[0]?.content;
    if (paragraphs && buildNarrationSegments(paragraphs).length > 0) {
      return { chapterId: candidateId, paragraphs };
    }
  }
  return null;
}

export async function prepareAudiobookChapter(options: {
  bookId: string;
  chapterId: string;
  voiceId?: string;
  speed?: number;
}): Promise<AudiobookManifest> {
  const voiceId = validateVoice(options.voiceId);
  const speed = validateSpeed(options.speed);
  const paragraphs = await loadChapter(options.bookId, options.chapterId);
  const sourceHash = translationSourceHash(paragraphs);
  const drafts = buildNarrationSegments(paragraphs);
  if (drafts.length === 0) throw new Error('当前章节没有可朗读的英文译文');

  await withTransaction(async (client) => {
    await enqueueSegments(
      client,
      { bookId: options.bookId, chapterId: options.chapterId, voiceId, speed },
      paragraphs,
      currentChapterPriority,
    );
  });
  const nextChapter = await findNextTranslatedChapter(options.bookId, options.chapterId);
  if (nextChapter) {
    await withTransaction(async (client) => {
      await enqueueSegments(
        client,
        { bookId: options.bookId, chapterId: nextChapter.chapterId, voiceId, speed },
        nextChapter.paragraphs,
        () => 30,
        1,
      );
    });
  }
  wakeMediaJobWorker();
  return getAudiobookManifest(options.chapterId, sourceHash, voiceId, speed);
}

export async function getAudiobookManifest(
  chapterId: string,
  sourceHash?: string,
  voiceId = 'bf_emma',
  speed = 0.95,
): Promise<AudiobookManifest> {
  let resolvedHash = sourceHash;
  if (!resolvedHash) {
    const contentResult = await getPool().query<{ content: Paragraph[]; book_id: string }>(
      'SELECT content, book_id FROM chapter_contents WHERE chapter_id = $1',
      [chapterId],
    );
    const row = contentResult.rows[0];
    if (!row) throw new Error('章节不存在');
    resolvedHash = translationSourceHash(row.content);
  }
  const result = await getPool().query<SegmentRow>(
    `SELECT * FROM audiobook_segments
      WHERE chapter_id = $1 AND source_hash = $2 AND voice_id = $3 AND speed = $4
      ORDER BY ordinal`,
    [chapterId, resolvedHash, validateVoice(voiceId), validateSpeed(speed)],
  );
  const first = result.rows[0];
  if (!first) throw new Error('当前章节尚未准备听书音频');
  const cueResult = await getPool().query<{
    id: string;
    segment_id: string;
    paragraph_id: string;
    ordinal: number;
    sentence_text: string;
    target_start: number;
    target_end: number;
    start_ms: number;
    end_ms: number;
  }>(
    `SELECT c.* FROM audiobook_sentence_cues c
       JOIN audiobook_segments s ON s.id = c.segment_id
      WHERE s.chapter_id = $1 AND s.source_hash = $2 AND s.voice_id = $3 AND s.speed = $4
      ORDER BY s.ordinal, c.ordinal`,
    [chapterId, resolvedHash, validateVoice(voiceId), validateSpeed(speed)],
  );
  const cuesBySegment = new Map<string, typeof cueResult.rows>();
  for (const cue of cueResult.rows) {
    const list = cuesBySegment.get(cue.segment_id) ?? [];
    list.push(cue);
    cuesBySegment.set(cue.segment_id, list);
  }
  const statuses = result.rows.map((row) => row.status);
  const status: MediaStatus = statuses.every((item) => item === 'ready')
    ? 'ready'
    : statuses.some((item) => item === 'failed')
      ? 'failed'
      : statuses.some((item) => item === 'processing')
        ? 'processing'
        : 'pending';
  return {
    bookId: first.book_id,
    chapterId,
    sourceHash: resolvedHash,
    voiceId: first.voice_id,
    speed: Number(first.speed),
    status,
    segments: result.rows.map((row) => ({
      id: row.id,
      ordinal: row.ordinal,
      text: row.segment_text,
      status: row.status,
      ...(row.file_path ? { audioUrl: `/api/media/${row.id}` } : {}),
      ...(row.duration_ms === null ? {} : { durationMs: row.duration_ms }),
      ...(row.error ? { error: row.error } : {}),
      cues: (cuesBySegment.get(row.id) ?? []).map((cue) => ({
        id: cue.id,
        paragraphId: cue.paragraph_id,
        ordinal: cue.ordinal,
        text: cue.sentence_text,
        targetStart: cue.target_start,
        targetEnd: cue.target_end,
        startMs: cue.start_ms,
        endMs: cue.end_ms,
      })),
    })),
  };
}
