import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { getPool, withTransaction } from './database';
import { saveAudio } from './audio-storage';
import { generateSpeech, type TtsTimestamp } from './tts-client';
import { tokenizeEnglish, type NarrationSentence } from './text-learning';

interface JobRow {
  id: string;
  job_type: 'audiobook' | 'dictionary_audio' | 'learning';
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}

let running = false;
let pollTimer: ReturnType<typeof setInterval> | undefined;

function payloadString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  return typeof value === 'string' ? value : '';
}

async function claimNextJob(): Promise<JobRow | null> {
  return withTransaction(async (client) => {
    const result = await client.query<JobRow>(
      `WITH next_job AS (
         SELECT id FROM media_jobs
          WHERE status = 'pending' AND attempts < max_attempts
          ORDER BY priority, created_at
          FOR UPDATE SKIP LOCKED LIMIT 1
       )
       UPDATE media_jobs j
          SET status = 'processing', attempts = attempts + 1,
              started_at = NOW(), updated_at = NOW(), error = NULL
         FROM next_job
        WHERE j.id = next_job.id
       RETURNING j.id, j.job_type, j.payload, j.attempts, j.max_attempts`,
    );
    return result.rows[0] ?? null;
  });
}

function dedupeTimestamps(timestamps: TtsTimestamp[]): TtsTimestamp[] {
  return timestamps.filter((item, index) => {
    const previous = timestamps[index - 1];
    return !(
      previous &&
      previous.word === item.word &&
      previous.startTime === item.startTime &&
      previous.endTime === item.endTime
    );
  });
}

interface TimestampToken {
  timestamp: TtsTimestamp;
  normalized: string;
}

interface ExpectedToken {
  normalized: string;
}

/**
 * Align the words returned by Kokoro with the words in the sentences we sent.
 *
 * Kokoro may return punctuation-only timestamp rows, and its word tokenizer
 * is not required to make exactly the same choices as our sentence tokenizer.
 * A positional cursor therefore drifts as soon as one row is added/omitted.
 * The small global alignment below keeps the mapping monotonic while allowing
 * unmatched expected or observed words.
 */
function alignTimestampWords(
  expected: ExpectedToken[],
  observed: TimestampToken[],
): Array<number | null> {
  const costs = Array.from(
    { length: expected.length + 1 },
    () => new Float64Array(observed.length + 1),
  );
  const steps = Array.from(
    { length: expected.length + 1 },
    () => new Uint8Array(observed.length + 1),
  );

  for (let row = 1; row <= expected.length; row += 1) {
    costs[row]![0] = row;
    steps[row]![0] = 1; // expected word is missing from TTS timestamps
  }
  for (let column = 1; column <= observed.length; column += 1) {
    costs[0]![column] = column;
    steps[0]![column] = 2; // extra TTS timestamp word
  }

  for (let row = 1; row <= expected.length; row += 1) {
    for (let column = 1; column <= observed.length; column += 1) {
      const exactMatch = expected[row - 1]!.normalized === observed[column - 1]!.normalized;
      const diagonal = costs[row - 1]![column - 1]! + (exactMatch ? 0 : 3);
      const missing = costs[row - 1]![column]! + 1;
      const extra = costs[row]![column - 1]! + 1;

      // Prefer an exact word match on ties, then a missing expected word,
      // keeping the traceback stable around repeated words such as "the".
      if (diagonal <= missing && diagonal <= extra) {
        costs[row]![column] = diagonal;
        steps[row]![column] = 0;
      } else if (missing <= extra) {
        costs[row]![column] = missing;
        steps[row]![column] = 1;
      } else {
        costs[row]![column] = extra;
        steps[row]![column] = 2;
      }
    }
  }

  const mapping = Array<number | null>(expected.length).fill(null);
  let row = expected.length;
  let column = observed.length;
  while (row > 0 || column > 0) {
    const step = steps[row]![column]!;
    if (step === 0) {
      if (expected[row - 1]!.normalized === observed[column - 1]!.normalized) {
        mapping[row - 1] = column - 1;
      }
      row -= 1;
      column -= 1;
    } else if (step === 1) {
      row -= 1;
    } else {
      column -= 1;
    }
  }
  return mapping;
}

export function buildCueTimings(
  sentences: NarrationSentence[],
  rawTimestamps: TtsTimestamp[],
  durationMs: number,
): Array<NarrationSentence & { startMs: number; endMs: number }> {
  const timestamps = dedupeTimestamps(rawTimestamps);
  const observed: TimestampToken[] = timestamps.flatMap((timestamp) =>
    tokenizeEnglish(timestamp.word).map((token) => ({
      timestamp,
      normalized: token.normalized,
    })),
  );
  const expected: ExpectedToken[] = sentences.flatMap((sentence) =>
    tokenizeEnglish(sentence.text).map((token) => ({
      normalized: token.normalized,
    })),
  );
  const mapping = alignTimestampWords(expected, observed);
  let expectedCursor = 0;

  return sentences.map((sentence) => {
    const tokenCount = tokenizeEnglish(sentence.text).length;
    const alignedTimestampIndexes = mapping
      .slice(expectedCursor, expectedCursor + tokenCount)
      .filter((index): index is number => index !== null);
    expectedCursor += tokenCount;

    const first = alignedTimestampIndexes[0];
    const last = alignedTimestampIndexes.at(-1);
    if (first !== undefined && last !== undefined) {
      const firstTimestamp = observed[first]!.timestamp;
      const lastTimestamp = observed[last]!.timestamp;
      const startMs = Math.max(0, Math.floor(firstTimestamp.startTime * 1000));
      return {
        ...sentence,
        startMs,
        endMs: Math.max(startMs + 1, Math.ceil(lastTimestamp.endTime * 1000)),
      };
    }
    const totalCharacters = Math.max(1, sentences.at(-1)?.segmentEnd ?? 1);
    return {
      ...sentence,
      startMs: Math.floor((sentence.segmentStart / totalCharacters) * durationMs),
      endMs: Math.max(
        1,
        Math.ceil((sentence.segmentEnd / totalCharacters) * Math.max(durationMs, 1000)),
      ),
    };
  });
}

async function processDictionaryAudio(client: PoolClient, payload: Record<string, unknown>) {
  const audioId = payloadString(payload, 'audioId');
  const result = await client.query<{
    id: string;
    entry_id: string;
    headword: string;
    accent: 'en-GB' | 'en-US';
    voice_id: string;
    content_hash: string;
  }>(
    `SELECT a.id::text, a.entry_id::text, e.headword, a.accent, a.voice_id, a.content_hash
       FROM dictionary_audio a JOIN dictionary_entries e ON e.id = a.entry_id
      WHERE a.id = $1`,
    [audioId],
  );
  const audio = result.rows[0];
  if (!audio) throw new Error('词典发音记录不存在');
  await client.query(
    `UPDATE dictionary_audio SET status = 'processing', error = NULL, updated_at = NOW()
      WHERE id = $1`,
    [audioId],
  );
  const speech = await generateSpeech(audio.headword, audio.voice_id, 0.88);
  const relativePath = await saveAudio(
    `dictionary/${audio.entry_id}/${audio.accent}-${audio.voice_id}-${audio.content_hash.slice(0, 12)}.mp3`,
    speech.audio,
  );
  await client.query(
    `UPDATE dictionary_audio
        SET status = 'ready', file_path = $2, duration_ms = $3,
            error = NULL, updated_at = NOW()
      WHERE id = $1`,
    [audioId, relativePath, speech.durationMs || null],
  );
}

async function processAudiobookSegment(client: PoolClient, payload: Record<string, unknown>) {
  const segmentId = payloadString(payload, 'segmentId');
  const sentences = (payload.sentences ?? []) as NarrationSentence[];
  const result = await client.query<{
    id: string;
    book_id: string;
    chapter_id: string;
    source_hash: string;
    voice_id: string;
    speed: string;
    segment_text: string;
  }>('SELECT * FROM audiobook_segments WHERE id = $1', [segmentId]);
  const segment = result.rows[0];
  if (!segment) throw new Error('听书片段不存在');
  await client.query(
    `UPDATE audiobook_segments SET status = 'processing', error = NULL, updated_at = NOW()
      WHERE id = $1`,
    [segmentId],
  );
  const speech = await generateSpeech(
    segment.segment_text,
    segment.voice_id,
    Number(segment.speed),
  );
  const relativePath = await saveAudio(
    `audiobook/${segment.book_id}/${segment.chapter_id}/${segment.source_hash.slice(0, 12)}-${segment.voice_id}-${segmentId}.mp3`,
    speech.audio,
  );
  const durationMs = Math.max(speech.durationMs, segment.segment_text.length * 55);
  const cues = buildCueTimings(sentences, speech.timestamps, durationMs);
  await client.query('DELETE FROM audiobook_sentence_cues WHERE segment_id = $1', [segmentId]);
  for (const cue of cues) {
    await client.query(
      `INSERT INTO audiobook_sentence_cues(
         id, segment_id, paragraph_id, sentence_id, ordinal, sentence_text,
         target_start, target_end, start_ms, end_ms
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        randomUUID(),
        segmentId,
        cue.paragraphId,
        cue.id,
        cue.ordinal,
        cue.text,
        cue.targetStart,
        cue.targetEnd,
        cue.startMs,
        cue.endMs,
      ],
    );
  }
  await client.query(
    `UPDATE audiobook_segments
        SET status = 'ready', file_path = $2, duration_ms = $3,
            error = NULL, updated_at = NOW()
      WHERE id = $1`,
    [segmentId, relativePath, durationMs],
  );
}

async function processJob(job: JobRow): Promise<void> {
  const client = await getPool().connect();
  try {
    if (job.job_type === 'dictionary_audio') {
      await processDictionaryAudio(client, job.payload);
    } else if (job.job_type === 'audiobook') {
      await processAudiobookSegment(client, job.payload);
    }
    await client.query(
      `UPDATE media_jobs SET status = 'ready', finished_at = NOW(), updated_at = NOW()
        WHERE id = $1`,
      [job.id],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : '媒体任务失败';
    const nextStatus = job.attempts >= job.max_attempts ? 'failed' : 'pending';
    await client.query(
      `UPDATE media_jobs SET status = $2, error = $3, updated_at = NOW(),
          finished_at = CASE WHEN $2 = 'failed' THEN NOW() ELSE NULL END
        WHERE id = $1`,
      [job.id, nextStatus, message],
    );
    const identifier =
      payloadString(job.payload, 'segmentId') || payloadString(job.payload, 'audioId');
    if (job.job_type === 'audiobook') {
      await client.query(
        `UPDATE audiobook_segments SET status = $2, error = $3, updated_at = NOW()
          WHERE id = $1`,
        [identifier, nextStatus === 'failed' ? 'failed' : 'pending', message],
      );
    } else if (job.job_type === 'dictionary_audio') {
      await client.query(
        `UPDATE dictionary_audio SET status = $2, error = $3, updated_at = NOW()
          WHERE id = $1`,
        [identifier, nextStatus === 'failed' ? 'failed' : 'pending', message],
      );
    }
  } finally {
    client.release();
  }
}

async function drainQueue(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (true) {
      const job = await claimNextJob();
      if (!job) break;
      await processJob(job);
    }
  } finally {
    running = false;
  }
}

export function wakeMediaJobWorker(): void {
  void drainQueue();
}

export async function startMediaJobWorker(): Promise<void> {
  await getPool().query(
    `UPDATE media_jobs SET status = 'pending', started_at = NULL, updated_at = NOW()
      WHERE status = 'processing'`,
  );
  if (!pollTimer) pollTimer = setInterval(wakeMediaJobWorker, 1500);
  wakeMediaJobWorker();
}
