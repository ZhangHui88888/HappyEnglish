import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import { harvestExamples } from '../../server/practice/media/example-harvest';
import { dispatchRoutes, practiceErrorResponse } from '../../server/practice/route-table';
import { mediaRoutes } from '../../server/practice/routes/media-routes';

const { query, clientQuery, withTransaction } = vi.hoisted(() => {
  const clientQuery = vi.fn();
  return {
    query: vi.fn(),
    clientQuery,
    withTransaction: vi.fn((operation: (client: PoolClient) => Promise<unknown>) =>
      operation({ query: clientQuery } as unknown as PoolClient),
    ),
  };
});
vi.mock('../../server/database', () => ({ getPool: () => ({ query }), withTransaction }));
vi.mock('../../server/tts-client', () => ({ generateSpeech: vi.fn() }));

const SET_TIMEOUT = "SET LOCAL statement_timeout = '1500ms'";

interface DictionaryRow {
  word_key: string;
  entry_id: string;
  headword: string;
  forms: string[];
}

function dictionaryRow(wordKey: string, forms: string[] = []): DictionaryRow {
  return { word_key: wordKey, entry_id: String(1000 + wordKey.length), headword: wordKey, forms };
}

const isInsert = (sql: unknown): boolean =>
  typeof sql === 'string' && sql.includes('INSERT INTO word_examples');

function candidateRow(wordKey: string, sentence = `A sentence with ${wordKey} inside it.`) {
  return { word_key: wordKey, sentence_text: sentence, source_ref: '1:2:3', match_text: wordKey };
}

/** The insert answers with the rows it was given, as the database stores them. */
function storedRows(params: unknown[] | undefined) {
  const [wordKeys = [], sentences = [], matches = []] = (params ?? []) as string[][];
  return wordKeys.map((wordKey, index) => ({
    word_key: wordKey,
    sentence_en: sentences[index] ?? '',
    sentence_zh: '',
    match_text: matches[index] ?? '',
  }));
}

/** Answers the candidate search of a batch with `rowsOf(word keys)` and stores what is inserted. */
function answerWith(rowsOf: (keys: string[]) => unknown[]): void {
  clientQuery.mockImplementation((sql: string, params?: unknown[]) => {
    if (sql === SET_TIMEOUT) return Promise.resolve({ rows: [] });
    if (isInsert(sql)) return Promise.resolve({ rows: storedRows(params) });
    return Promise.resolve({ rows: rowsOf((params?.[0] ?? []) as string[]) });
  });
}

/** Answers every harvest statement with an example for each word key of its batch. */
function answerEveryWord(): void {
  answerWith((batch) => batch.map((key) => candidateRow(key)));
}

/** The candidate searches (one per batch). */
function harvestCalls(): unknown[][] {
  return clientQuery.mock.calls.filter(([sql]) => sql !== SET_TIMEOUT && !isInsert(sql));
}

const keys = (count: number) =>
  Array.from({ length: count }, (_, index) => `w${String(index).padStart(2, '0')}`);

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
  withTransaction.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('harvestExamples', () => {
  it('runs ten words per statement, each in its own transaction after SET LOCAL', async () => {
    query.mockResolvedValueOnce({ rows: keys(25).map((key) => dictionaryRow(key)) });
    answerEveryWord();
    const examples = await harvestExamples(keys(25));
    expect(Object.keys(examples)).toHaveLength(25);
    expect(withTransaction).toHaveBeenCalledTimes(3);
    expect(harvestCalls().map(([, params]) => (params as string[][])[0])).toEqual([
      keys(25).slice(0, 10),
      keys(25).slice(10, 20),
      keys(25).slice(20),
    ]);
    // SET LOCAL is the first statement of every transaction (then the search and the insert).
    const statements = clientQuery.mock.calls.map(([sql]) => sql as string);
    expect(statements.filter((_, index) => index % 3 === 0)).toEqual(Array(3).fill(SET_TIMEOUT));
    expect(statements.filter(isInsert)).toHaveLength(3);
  });

  it('returns the stored rows as novel examples keyed by word key', async () => {
    query.mockResolvedValueOnce({ rows: [dictionaryRow('look', ['looked'])] });
    clientQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ ...candidateRow('look'), sentence_text: 'She looked up.', match_text: 'looked' }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            word_key: 'look',
            sentence_en: 'She looked up.',
            sentence_zh: '',
            match_text: 'looked',
          },
        ],
      });
    await expect(harvestExamples(['look'])).resolves.toEqual({
      look: { en: 'She looked up.', zh: '', match: 'looked', source: 'novel' },
    });
  });

  it('stores the candidates tidied, the first one per word that keeps its match (W-18)', async () => {
    query.mockResolvedValueOnce({ rows: [dictionaryRow('dive'), dictionaryRow('here')] });
    answerWith(() => [
      candidateRow('dive', 'The dive timer will reset in thirty seconds.】'),
      candidateRow('dive', 'A longer sentence about the dive that comes second.'),
      candidateRow('here', '“I' + "'" + ' m here as your guide, as long as you want!'),
    ]);
    const examples = await harvestExamples(['dive', 'here']);
    const insert = clientQuery.mock.calls.find(([sql]) => isInsert(sql));
    expect(insert?.[1]).toEqual([
      ['dive', 'here'],
      [
        'The dive timer will reset in thirty seconds.',
        "I'm here as your guide, as long as you want!",
      ],
      ['dive', 'here'],
      ['1:2:3', '1:2:3'],
    ]);
    expect(examples.here?.en).toBe("I'm here as your guide, as long as you want!");
  });

  it('skips a candidate that loses its match in the clean-up and inserts nothing for none', async () => {
    query.mockResolvedValueOnce({ rows: [dictionaryRow('im')] });
    answerWith(() => [
      {
        ...candidateRow('im', 'Say “I' + "'" + ' m” loudly, please, right now!'),
        match_text: "I' m",
      },
    ]);
    await expect(harvestExamples(['im'])).resolves.toEqual({});
    expect(clientQuery.mock.calls.some(([sql]) => isInsert(sql))).toBe(false);
  });

  it('passes word keys, entry ids and one escaped pattern per word', async () => {
    query.mockResolvedValueOnce({
      rows: [
        { word_key: 'look', entry_id: '42', headword: 'look', forms: ['looked', 'looks'] },
        { word_key: 'e.g.', entry_id: '7', headword: 'e.g.', forms: [] },
      ],
    });
    clientQuery.mockResolvedValue({ rows: [] });
    await harvestExamples(['look', 'e.g.']);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('dictionary_forms'), [
      ['look', 'e.g.'],
    ]);
    expect(harvestCalls()[0]?.[1]).toEqual([
      ['look', 'e.g.'],
      [42, 7],
      ['\\m(?:looked|looks|look)\\M', '\\m(?:e\\.g\\.)\\M'],
    ]);
  });

  it('normalises and de-duplicates the keys and skips words outside the dictionary', async () => {
    query.mockResolvedValueOnce({ rows: [dictionaryRow('look')] });
    answerEveryWord();
    const examples = await harvestExamples(['Look', ' look ', 'LOOK', 'zzqx', '   ']);
    expect(query.mock.calls[0]?.[1]).toEqual([['look', 'zzqx']]);
    expect(harvestCalls()).toHaveLength(1);
    expect(harvestCalls()[0]?.[1]).toEqual([['look'], [1004], ['\\m(?:look)\\M']]);
    expect(Object.keys(examples)).toEqual(['look']);
  });

  it('opens no transaction when no word is a dictionary headword', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(harvestExamples(['zzqx'])).resolves.toEqual({});
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('does not query at all for an empty list', async () => {
    await expect(harvestExamples([])).resolves.toEqual({});
    expect(query).not.toHaveBeenCalled();
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('stops before the next batch once 2.5 s have passed and keeps what it found', async () => {
    query.mockResolvedValueOnce({ rows: keys(30).map((key) => dictionaryRow(key)) });
    answerEveryWord();
    // start, check before batch 1, check before batch 2
    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(1100)
      .mockReturnValueOnce(3500);
    const examples = await harvestExamples(keys(30));
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(Object.keys(examples)).toEqual(keys(10));
  });

  it('still runs the next batch at 2.499 s', async () => {
    query.mockResolvedValueOnce({ rows: keys(20).map((key) => dictionaryRow(key)) });
    answerEveryWord();
    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(2499);
    await harvestExamples(keys(20));
    expect(withTransaction).toHaveBeenCalledTimes(2);
  });

  it('stops at a cancelled statement (57014) and returns the earlier batches', async () => {
    query.mockResolvedValueOnce({ rows: keys(30).map((key) => dictionaryRow(key)) });
    answerWith((batch) => {
      if (batch.includes('w10')) {
        throw Object.assign(new Error('canceling statement'), { code: '57014' });
      }
      return batch.map((key) => candidateRow(key));
    });
    const examples = await harvestExamples(keys(30));
    expect(withTransaction).toHaveBeenCalledTimes(2);
    expect(Object.keys(examples)).toEqual(keys(10));
  });

  it('lets any other database error through', async () => {
    query.mockResolvedValueOnce({ rows: [dictionaryRow('look')] });
    clientQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(Object.assign(new Error('relation missing'), { code: '42P01' }));
    await expect(harvestExamples(['look'])).rejects.toMatchObject({ code: '42P01' });
  });
});

describe('POST /api/practice/examples/harvest', () => {
  function post(body: unknown): Promise<Response | undefined> {
    const request = new Request('http://localhost/api/practice/examples/harvest', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return dispatchRoutes(mediaRoutes, request).catch(practiceErrorResponse);
  }

  it('answers { examples } with 200', async () => {
    query.mockResolvedValueOnce({ rows: [dictionaryRow('look')] });
    answerEveryWord();
    const response = await post({ wordKeys: ['look'] });
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      examples: {
        look: { en: 'A sentence with look inside it.', zh: '', match: 'look', source: 'novel' },
      },
    });
  });

  it('answers 200 with the partial result when a statement is cancelled', async () => {
    query.mockResolvedValueOnce({ rows: keys(15).map((key) => dictionaryRow(key)) });
    answerWith((batch) => {
      if (batch.includes('w10')) throw Object.assign(new Error(), { code: '57014' });
      return batch.map((key) => candidateRow(key));
    });
    const response = await post({ wordKeys: keys(15) });
    expect(response?.status).toBe(200);
    const body = (await response?.json()) as { examples: Record<string, unknown> };
    expect(Object.keys(body.examples)).toEqual(keys(10));
  });

  it('accepts 40 word keys and rejects 41', async () => {
    query.mockResolvedValue({ rows: [] });
    expect((await post({ wordKeys: keys(40) }))?.status).toBe(200);
    const tooMany = await post({ wordKeys: keys(41) });
    expect(tooMany?.status).toBe(400);
    expect(await tooMany?.json()).toMatchObject({ code: 'validation_failed' });
  });

  it.each([[{}], [{ wordKeys: 'look' }], [{ wordKeys: [1, 2] }], [[]]])(
    'rejects the body %j with 400 validation_failed',
    async (body) => {
      const response = await post(body);
      expect(response?.status).toBe(400);
      expect(await response?.json()).toMatchObject({ code: 'validation_failed' });
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('answers 500 internal_error for an unexpected database failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    query.mockRejectedValueOnce(new Error('connection refused'));
    const response = await post({ wordKeys: ['look'] });
    expect(response?.status).toBe(500);
    expect(await response?.json()).toMatchObject({ code: 'internal_error' });
  });
});
