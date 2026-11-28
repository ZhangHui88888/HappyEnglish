import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LearnerWordState, PracticeWordSource } from 'src/models/practice';
import { splitSyllables } from '../../server/practice/books/syllables';
import {
  buildLearnerWordItems,
  buildPracticeWords,
  loadChapterWordSources,
  loadWordSourcesByKeys,
} from '../../server/practice/books/word-payload';
import { LEARNER_DEFINITION_SQL } from '../../server/practice/books/word-payload-meaning';

const { query, loadLearnerStates } = vi.hoisted(() => ({
  query: vi.fn(),
  loadLearnerStates: vi.fn(),
}));
vi.mock('../../server/database', () => ({
  getPool: () => ({ query }),
  withTransaction: vi.fn(),
}));
vi.mock('../../server/practice/learner/learner-state', () => ({ loadLearnerStates }));

type Rows = Array<Record<string, unknown>>;
type Responder = [RegExp, (params: unknown[]) => Rows];

function respond(responders: Responder[]): void {
  query.mockImplementation((sql: string, params: unknown[] = []) => {
    const match = responders.find(([pattern]) => pattern.test(sql));
    return Promise.resolve({ rows: match ? match[1](params) : [] });
  });
}

function callsMatching(pattern: RegExp): unknown[][] {
  return query.mock.calls.filter(([sql]) => pattern.test(String(sql))) as unknown[][];
}

function state(wordKey: string, overrides: Partial<LearnerWordState> = {}): LearnerWordState {
  return {
    wordKey,
    isFavorite: false,
    isMastered: false,
    inErrorBook: false,
    inReview: false,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    ...overrides,
  };
}

const DICTIONARY = /FROM dictionary_entries e\s+WHERE e\.id = ANY/;
const EXAMPLES = /FROM word_examples x/;
const BOOK_POOL = /md5\(i\.word_key/;
const RANDOM_POOL = /md5\(e\.id::text/;

/** While a book item exists its meaning counts (even an empty one); else the learner copy. */
const CUSTOM_MEANING =
  /CASE WHEN bi\.headword IS NULL THEN NULLIF\(btrim\(lw\.custom_definition\), ''\)\s+ELSE NULLIF\(btrim\(bi\.custom_definition\), ''\) END/;

/** The newest item of the word `key`, one with a meaning first, joined as `bi`. */
const NEWEST_ITEM_OF = (key: string) =>
  new RegExp(
    `LEFT JOIN LATERAL \\(SELECT i\\.headword, i\\.entry_id, i\\.custom_definition\\s+FROM word_book_items i\\s+WHERE i\\.word_key = ${key.replace('.', '\\.')}\\s+ORDER BY \\(btrim\\(COALESCE\\(i\\.custom_definition, ''\\)\\) <> ''\\) DESC, i\\.id DESC\\s+LIMIT 1\\) bi ON TRUE`,
  );

const entries: Rows = [
  {
    id: 2689,
    normalized_headword: 'abandon',
    phonetic_uk: "ә'bændәn",
    phonetic_us: '/əˈbændən/',
    definition_zh: 'vt. 放弃, 抛弃, 遗弃\r\nn. 放任',
    parts_of_speech: ['vt', 'n'],
  },
  {
    id: 150175,
    normalized_headword: 'committee',
    phonetic_uk: "kә'miti",
    phonetic_us: null,
    definition_zh: 'n. 委员会',
    parts_of_speech: ['n'],
  },
  {
    id: 9,
    normalized_headword: 'banana',
    phonetic_uk: null,
    phonetic_us: null,
    definition_zh: 'n. 香蕉',
    parts_of_speech: 'broken',
  },
];

beforeEach(() => {
  query.mockReset();
  loadLearnerStates.mockReset();
  loadLearnerStates.mockImplementation((keys: string[]) =>
    Promise.resolve(new Map(keys.map((key) => [key, state(key, { streak: key.length })]))),
  );
});

describe('loadChapterWordSources', () => {
  it('reads the chapter in order and omits empty fields', async () => {
    respond([
      [
        /WHERE i\.chapter_id = \$1::bigint/,
        () => [
          { word_key: 'abandon', headword: 'abandon', entry_id: 2689, custom_definition: null },
          { word_key: 'zzq', headword: 'Zzq', entry_id: null, custom_definition: ' 自造 ' },
        ],
      ],
    ]);
    await expect(loadChapterWordSources(42)).resolves.toEqual([
      { wordKey: 'abandon', headword: 'abandon', entryId: 2689 },
      { wordKey: 'zzq', headword: 'Zzq', customDefinition: '自造' },
    ]);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('ORDER BY i.position');
    expect(params).toEqual([42]);
  });
});

describe('loadWordSourcesByKeys', () => {
  it('sends no query for no keys', async () => {
    await expect(loadWordSourcesByKeys([])).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it('resolves every key in input order with one query', async () => {
    respond([
      [
        /WITH ORDINALITY AS k\(key, ord\)/,
        (params) =>
          (params[0] as string[]).map((key) => ({
            word_key: key,
            headword: key === 'unknown' ? key : key.toUpperCase(),
            entry_id: key === 'unknown' ? null : 7,
            custom_definition: null,
          })),
      ],
    ]);
    const sources = await loadWordSourcesByKeys(['zebra', 'unknown', 'apple']);
    expect(sources.map((source) => source.wordKey)).toEqual(['zebra', 'unknown', 'apple']);
    expect(sources[1]).toEqual({ wordKey: 'unknown', headword: 'unknown' });
    expect(query).toHaveBeenCalledTimes(1);
    const sql = String(query.mock.calls[0]?.[0]);
    expect(sql.indexOf('learner_words')).toBeLessThan(sql.indexOf('word_book_items'));
    expect(sql).toContain('ORDER BY k.ord');
  });
});

describe('custom meanings of words looked up by key', () => {
  it.each([
    ['review, mistake and saved-word sessions', loadWordSourcesByKeys],
    ['the learner lists', buildLearnerWordItems],
  ])('%s show an edited book meaning; the learner copy only after deletion', async (_, load) => {
    respond([]);
    await load(['harbor']);
    const sql = String(query.mock.calls[0]?.[0]);
    expect(sql).toMatch(new RegExp(`${CUSTOM_MEANING.source} AS custom_definition`));
    expect(sql).toMatch(NEWEST_ITEM_OF('k.key'));
  });
});

describe('buildPracticeWords', () => {
  const sources: PracticeWordSource[] = [
    { wordKey: 'abandon', headword: 'abandon', entryId: 2689 },
    { wordKey: 'committee', headword: 'committee' },
  ];

  it('sends no query for no words', async () => {
    await expect(buildPracticeWords([], { withOptions: true })).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
    expect(loadLearnerStates).not.toHaveBeenCalled();
  });

  it('fills dictionary fields, syllables, the best example and the learner state', async () => {
    respond([
      [DICTIONARY, () => entries],
      [
        EXAMPLES,
        () => [
          {
            word_key: 'abandon',
            sentence_en: 'They abandoned the plan.',
            sentence_zh: '他们放弃了计划。',
            match_text: 'abandoned',
            source: 'user',
          },
        ],
      ],
    ]);
    const [abandon, committee] = await buildPracticeWords(sources, { withOptions: false });
    expect(abandon).toEqual({
      wordKey: 'abandon',
      headword: 'abandon',
      entryId: 2689,
      phoneticUk: '/əˈbændən/',
      phoneticUs: '/əˈbændən/',
      partsOfSpeech: ['vt', 'n'],
      definition: 'vt. 放弃, 抛弃, 遗弃\nn. 放任',
      senses: [
        { pos: 'vt.', text: '放弃, 抛弃, 遗弃' },
        { pos: 'n.', text: '放任' },
      ],
      shortDefinition: { pos: 'vt.', text: '放弃, 抛弃' },
      // TeX hyphenation, not strict syllables: only the wiring is asserted (SPEC 6.4).
      syllables: splitSyllables('abandon'),
      example: {
        en: 'They abandoned the plan.',
        zh: '他们放弃了计划。',
        match: 'abandoned',
        source: 'user',
      },
      state: state('abandon', { streak: 7 }),
    });
    // A source without entry id is matched to the dictionary by its key.
    expect(committee).toMatchObject({ entryId: 150175, phoneticUk: '/kəˈmiti/' });
    expect(committee).not.toHaveProperty('phoneticUs');
    expect(committee).not.toHaveProperty('example');
    expect(committee).not.toHaveProperty('options');
    expect(callsMatching(DICTIONARY)[0]?.[1]).toEqual([[2689], ['committee']]);
    expect(callsMatching(EXAMPLES)[0]?.[1]).toEqual([['abandon', 'committee']]);
    expect(loadLearnerStates).toHaveBeenCalledWith(['abandon', 'committee']);
  });

  it('lets a non-empty custom meaning win and copes with unknown words', async () => {
    respond([[DICTIONARY, () => entries]]);
    const [custom, unknown] = await buildPracticeWords(
      [
        { wordKey: 'abandon', headword: 'abandon', entryId: 2689, customDefinition: 'v. 丢下' },
        { wordKey: 'zzq', headword: 'zzq' },
      ],
      { withOptions: false },
    );
    expect(custom).toMatchObject({
      definition: 'v. 丢下',
      senses: [{ pos: 'v.', text: '丢下' }],
      shortDefinition: { pos: 'v.', text: '丢下' },
      phoneticUk: '/əˈbændən/',
    });
    expect(unknown).toEqual({
      wordKey: 'zzq',
      headword: 'zzq',
      partsOfSpeech: [],
      definition: '',
      senses: [],
      syllables: 'zzq',
      state: state('zzq', { streak: 3 }),
    });
  });

  it('builds options from the session words when they are enough', async () => {
    respond([[DICTIONARY, () => entries]]);
    const session: PracticeWordSource[] = [
      { wordKey: 'apple', headword: 'apple', customDefinition: 'n. 苹果' },
      { wordKey: 'pear', headword: 'pear', customDefinition: 'n. 梨' },
      { wordKey: 'plum', headword: 'plum', customDefinition: 'n. 李子' },
      { wordKey: 'fig', headword: 'fig', customDefinition: 'n. 无花果' },
    ];
    const words = await buildPracticeWords(session, {
      withOptions: true,
      optionPoolBookId: 3,
      optionSeed: 'chapter:5',
    });
    for (const word of words) {
      expect(word.options).toHaveLength(4);
      expect(word.options).toContainEqual({
        wordKey: word.wordKey,
        pos: 'n.',
        text: word.shortDefinition?.text,
      });
    }
    expect(callsMatching(BOOK_POOL)).toHaveLength(0);
    expect(callsMatching(RANDOM_POOL)).toHaveLength(0);
    const again = await buildPracticeWords(session, {
      withOptions: true,
      optionSeed: 'chapter:5',
    });
    expect(again.map((word) => word.options)).toEqual(words.map((word) => word.options));
  });

  it('falls back to the book pool, then to random dictionary entries', async () => {
    respond([
      [DICTIONARY, () => entries],
      [BOOK_POOL, () => [{ word_key: 'pear', definition: 'n. 梨' }]],
      [
        RANDOM_POOL,
        () => [
          { word_key: 'plum', definition: 'n. 李子' },
          { word_key: 'fig', definition: 'n. 无花果' },
          { word_key: 'empty', definition: '   ' },
        ],
      ],
    ]);
    const [abandon, committee] = await buildPracticeWords(sources, {
      withOptions: true,
      optionPoolBookId: 3,
      optionSeed: 'chapter:5',
    });
    const keys = abandon?.options?.map((option) => option.wordKey) ?? [];
    expect(keys).toHaveLength(4);
    expect(keys).toEqual(expect.arrayContaining(['abandon', 'committee', 'pear']));
    expect(keys.some((key) => key === 'plum' || key === 'fig')).toBe(true);
    expect(committee?.options).toHaveLength(4);
    const bookCall = callsMatching(BOOK_POOL)[0];
    expect(bookCall?.[1]).toEqual([3, ['abandon', 'committee'], 'chapter:5', 40]);
    expect(callsMatching(RANDOM_POOL)[0]?.[1]).toEqual([
      ['ielts', 'toefl', 'gre', 'cet6', 'cet4', 'ky', 'gk', 'zk'],
      ['abandon', 'committee'],
      'chapter:5',
      40,
    ]);
  });

  it('skips the book pool without a book and leaves a word without four options bare', async () => {
    respond([
      [DICTIONARY, () => entries],
      [RANDOM_POOL, () => [{ word_key: 'plum', definition: 'n. 李子' }]],
    ]);
    const words = await buildPracticeWords(sources, { withOptions: true });
    expect(callsMatching(BOOK_POOL)).toHaveLength(0);
    expect(callsMatching(RANDOM_POOL)[0]?.[1]).toContain('practice');
    expect(words.every((word) => !('options' in word))).toBe(true);
  });

  it('refuses a word without learner state', async () => {
    respond([[DICTIONARY, () => entries]]);
    loadLearnerStates.mockResolvedValueOnce(new Map());
    await expect(buildPracticeWords(sources, { withOptions: false })).rejects.toThrow('abandon');
  });
});

describe('buildLearnerWordItems', () => {
  const LEARNER_ITEMS = /wrong_book_id/;
  const itemRow = {
    word_key: 'abandon',
    headword: 'abandon',
    entry_id: 2689,
    phonetic_uk: "ә'bændәn",
    phonetic_us: null,
    definition_zh: 'vt. 放弃, 抛弃',
    custom_definition: null,
    last_wrong_at: new Date('2026-11-27T10:00:00.000Z'),
    last_wrong_date: '2026-11-27',
    last_wrong_input: 'abandom',
    last_wrong_mode: 'dictation',
    wrong_book_id: 4,
    wrong_book_kind: 'builtin',
    wrong_book_title: 'IELTS',
    wrong_book_key: 'ielts',
    wrong_chapter_id: 40,
    wrong_chapter_position: 2,
    wrong_chapter_title: null,
    favorited_at: '2026-11-26T09:00:00.000Z',
    mastered_at: null,
  };

  it('sends no query for no keys', async () => {
    await expect(buildLearnerWordItems([])).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it('maps rows in input order with the last mistake and its book and chapter', async () => {
    respond([
      [
        LEARNER_ITEMS,
        () => [
          itemRow,
          {
            ...itemRow,
            word_key: 'zzq',
            headword: 'zzq',
            entry_id: null,
            phonetic_uk: null,
            definition_zh: null,
            custom_definition: 'n. 自造',
            last_wrong_at: null,
            last_wrong_date: null,
            last_wrong_input: null,
            last_wrong_mode: 'typing',
            wrong_book_id: null,
            wrong_book_kind: null,
            wrong_chapter_id: null,
            wrong_chapter_position: null,
            favorited_at: null,
            mastered_at: '2026-11-25T08:00:00.000Z',
          },
        ],
      ],
    ]);
    const [first, second] = await buildLearnerWordItems(['abandon', 'zzq']);
    expect(first).toEqual({
      wordKey: 'abandon',
      headword: 'abandon',
      entryId: 2689,
      phoneticUk: '/əˈbændən/',
      definition: 'vt. 放弃, 抛弃',
      shortDefinition: { pos: 'vt.', text: '放弃, 抛弃' },
      state: state('abandon', { streak: 7 }),
      lastWrongAt: '2026-11-27T10:00:00.000Z',
      lastWrongDate: '2026-11-27',
      lastWrongInput: 'abandom',
      lastWrongMode: 'dictation',
      lastWrongBook: { id: 4, kind: 'builtin', title: 'IELTS', builtinKey: 'ielts' },
      lastWrongChapter: { id: 40, position: 2 },
      favoritedAt: '2026-11-26T09:00:00.000Z',
    });
    expect(second).toEqual({
      wordKey: 'zzq',
      headword: 'zzq',
      definition: 'n. 自造',
      shortDefinition: { pos: 'n.', text: '自造' },
      state: state('zzq', { streak: 3 }),
      masteredAt: '2026-11-25T08:00:00.000Z',
    });
    expect(query.mock.calls[0]?.[1]).toEqual([['abandon', 'zzq']]);
    expect(String(query.mock.calls[0]?.[0])).toContain('ORDER BY k.ord');
  });
});

describe('LEARNER_DEFINITION_SQL', () => {
  it('is the definition a list shows: custom meaning, then the dictionary by id, then by key', () => {
    expect(LEARNER_DEFINITION_SQL).toMatch(
      new RegExp(
        `^\\(SELECT COALESCE\\(${CUSTOM_MEANING.source}, de\\.definition_zh, dk\\.definition_zh\\)`,
      ),
    );
    expect(LEARNER_DEFINITION_SQL).toMatch(NEWEST_ITEM_OF('lw.word_key'));
    expect(LEARNER_DEFINITION_SQL).toContain(
      'LEFT JOIN dictionary_entries de ON de.id = lw.entry_id',
    );
    expect(LEARNER_DEFINITION_SQL).toContain(
      'LEFT JOIN dictionary_entries dk ON de.id IS NULL AND dk.normalized_headword = lw.word_key)',
    );
  });
});
