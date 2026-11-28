import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paragraph } from 'src/models/novel';
import { audioValidatorHeaders, parseByteRange } from '../../server/audio-storage';
import { loadChapterParagraphs } from '../../server/chapter-content-loader';
import { RELIABLE_ENTRY_SQL } from '../../server/dictionary-service';
import * as wordPayload from '../../server/practice/books/word-payload';
import * as learnerState from '../../server/practice/learner/learner-state';
import * as listeningService from '../../server/practice/listening/listening-service';
import * as speechService from '../../server/practice/media/speech-service';
import * as sessionQueries from '../../server/practice/sessions/session-queries';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));

beforeEach(() => {
  query.mockReset();
});

describe('loadChapterParagraphs', () => {
  const paragraphs: Paragraph[] = [
    { id: 'p1', text: '第一段', selectedTranslationId: 't1', translations: [] },
  ];

  it('returns the stored paragraphs of a chapter of that book', async () => {
    query.mockResolvedValueOnce({ rows: [{ content: paragraphs }] });
    await expect(loadChapterParagraphs('book-1', 'chapter-1')).resolves.toBe(paragraphs);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(
      'SELECT content FROM chapter_contents WHERE chapter_id = $1 AND book_id = $2',
      ['chapter-1', 'book-1'],
    );
  });

  it('keeps the old error when the chapter is missing or belongs to another book', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(loadChapterParagraphs('book-1', 'chapter-x')).rejects.toThrow(
      '章节不存在或不属于当前书籍',
    );
  });

  it('accepts a chapter that exists but has no paragraphs yet', async () => {
    query.mockResolvedValueOnce({ rows: [{ content: [] }] });
    await expect(loadChapterParagraphs('book-1', 'chapter-1')).resolves.toEqual([]);
  });
});

describe('audioValidatorHeaders', () => {
  it('builds a quoted etag from size and modification time, plus an HTTP date', () => {
    expect(audioValidatorHeaders(4348, 1795819267589)).toEqual({
      etag: '"4348-1795819267589"',
      'last-modified': 'Fri, 27 Nov 2026 22:41:07 GMT',
    });
  });

  it('drops the fraction of a millisecond some file systems report', () => {
    expect(audioValidatorHeaders(10, 1795819267589.2205).etag).toBe('"10-1795819267589"');
  });

  it('changes when the file changes', () => {
    const original = audioValidatorHeaders(4348, 1795819267589).etag;
    expect(audioValidatorHeaders(4349, 1795819267589).etag).not.toBe(original);
    expect(audioValidatorHeaders(4348, 1795819267590).etag).not.toBe(original);
  });
});

describe('parseByteRange', () => {
  it('reads closed and open ranges, clamping the end to the file', () => {
    expect(parseByteRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 });
    expect(parseByteRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 });
  });

  it('serves the last N bytes for the suffix form', () => {
    expect(parseByteRange('bytes=-200', 1000)).toEqual({ start: 800, end: 999 });
    expect(parseByteRange('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 });
  });

  it('rejects ranges that cannot be satisfied', () => {
    expect(parseByteRange('bytes=-', 1000)).toBeNull();
    expect(parseByteRange('bytes=-0', 1000)).toBeNull();
    expect(parseByteRange('bytes=1000-', 1000)).toBeNull();
    expect(parseByteRange('bytes=50-10', 1000)).toBeNull();
    expect(parseByteRange('bytes=0-1,5-9', 1000)).toBeNull();
    expect(parseByteRange('items=0-1', 1000)).toBeNull();
    expect(parseByteRange('bytes=0-', 0)).toBeNull();
  });
});

describe('RELIABLE_ENTRY_SQL', () => {
  it('is exported as a parenthesised condition on the alias e', () => {
    expect(RELIABLE_ENTRY_SQL.startsWith('(')).toBe(true);
    expect(RELIABLE_ENTRY_SQL.endsWith(')')).toBe(true);
    expect(RELIABLE_ENTRY_SQL).toContain('cardinality(e.tags) > 0');
  });
});

describe('server seams other practice modules build on', () => {
  const seams: Array<[string, Record<string, unknown>, string[]]> = [
    [
      'books/word-payload',
      wordPayload,
      [
        'loadChapterWordSources',
        'loadWordSourcesByKeys',
        'buildPracticeWords',
        'buildLearnerWordItems',
      ],
    ],
    [
      'learner/learner-state',
      learnerState,
      ['toLearnerWordState', 'loadLearnerStates', 'setMasteryForKeys'],
    ],
    [
      'sessions/session-queries',
      sessionQueries,
      ['loadChapterSessionSummaries', 'loadCompletedChapterCounts', 'endUnfinishedChapterSessions'],
    ],
    ['media/speech-service', speechService, ['normalizeSpeechText', 'getSpeechAudioPath']],
    ['listening/listening-service', listeningService, ['createListeningMaterial']],
  ];

  it.each(seams)('%s exports the agreed functions', (_file, module, functionNames) => {
    for (const name of functionNames) {
      expect(typeof module[name], name).toBe('function');
    }
  });

  it('learner-state exposes the column list its row mapper reads', () => {
    expect(typeof learnerState.LEARNER_STATE_COLUMNS).toBe('string');
    expect(learnerState.LEARNER_STATE_COLUMNS).toContain('word_key');
  });
});
