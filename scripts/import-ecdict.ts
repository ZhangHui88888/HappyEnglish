import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parse } from 'csv-parse';
import { Pool } from 'pg';

const VERSION = '1.0.28';
const SOURCE_URL = 'https://raw.githubusercontent.com/skywind3000/ECDICT/8defb76/ecdict.csv';
const DEFAULT_PATH = resolve('data/import/ecdict-1.0.28.csv');
const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://happyenglish:happyenglish_dev@127.0.0.1:5433/happyenglish';

type CsvRow = Record<string, string | undefined>;

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function ensureSource(): Promise<string> {
  const explicit = argument('--source');
  if (explicit) return resolve(explicit);
  const target = DEFAULT_PATH;
  if (await Bun.file(target).exists()) return target;
  await mkdir(resolve('data/import'), { recursive: true });
  console.info(`下载 ECDICT ${VERSION}…`);
  const response = await fetch(SOURCE_URL);
  if (!response.ok || !response.body) throw new Error(`ECDICT 下载失败：${response.status}`);
  await pipeline(
    response.body as unknown as NodeJS.ReadableStream,
    createWriteStream(target, { flags: 'wx' }),
  );
  return target;
}

async function fileSha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

function normalize(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en-US').trim();
}

function list(value: string | undefined): string[] {
  return [
    ...new Set(
      (value ?? '')
        .split(/[\s,/]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function definition(value: string | undefined): string | null {
  return value?.replace(/\\n/g, '\n').trim() || null;
}

const PARTS_OF_SPEECH = new Set([
  'a',
  'ad',
  'adv',
  'art',
  'aux',
  'conj',
  'int',
  'n',
  'num',
  'prep',
  'pron',
  'v',
  'vi',
  'vt',
]);

function partsOfSpeech(row: CsvRow): string[] {
  const explicit = list(row.pos).map((part) => part.replace(/\.$/, '').toLowerCase());
  const inferred = [...(definition(row.translation) ?? '').matchAll(/(?:^|\n)([a-z]{1,5})\.\s*/gi)]
    .map((match) => match[1]?.toLowerCase() ?? '')
    .filter((part) => PARTS_OF_SPEECH.has(part));
  return [...new Set([...explicit, ...inferred])];
}

function parseExchange(value: string | undefined): Array<{ form: string; relation: string }> {
  const forms: Array<{ form: string; relation: string }> = [];
  for (const item of (value ?? '').split('/')) {
    const separator = item.indexOf(':');
    if (separator <= 0) continue;
    const relation = item.slice(0, separator).trim();
    for (const form of item
      .slice(separator + 1)
      .split(/[,|]/)
      .map((part) => part.trim())
      .filter(Boolean)) {
      forms.push({ form, relation });
    }
  }
  return forms;
}

async function importBatch(pool: Pool, rows: CsvRow[]): Promise<void> {
  const entries = rows
    .map((row) => ({
      headword: row.word?.trim() ?? '',
      normalized: normalize(row.word ?? ''),
      phoneticUk: row.phonetic?.trim() || null,
      definitionZh: definition(row.translation),
      definitionEn: definition(row.definition),
      partsOfSpeech: partsOfSpeech(row),
      tags: list(row.tag),
      exchange: row.exchange ?? '',
      rawData: {
        collins: row.collins || null,
        oxford: row.oxford || null,
        bnc: row.bnc || null,
        frequency: row.frq || null,
      },
    }))
    .filter((entry) => entry.headword && entry.normalized);
  if (entries.length === 0) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO dictionary_entries(
         headword, normalized_headword, phonetic_uk, definition_zh, definition_en,
         parts_of_speech, tags, exchange, source_id, raw_data
       )
       SELECT x.headword, x.normalized, x.phonetic_uk, x.definition_zh, x.definition_en,
              x.parts_of_speech, x.tags, x.exchange, 'ecdict', x.raw_data
         FROM jsonb_to_recordset($1::jsonb) AS x(
           headword text, normalized text, phonetic_uk text, definition_zh text,
           definition_en text, parts_of_speech jsonb, tags text[], exchange jsonb, raw_data jsonb
         )
       ON CONFLICT (normalized_headword) DO UPDATE SET
         headword = EXCLUDED.headword,
         phonetic_uk = EXCLUDED.phonetic_uk,
         definition_zh = EXCLUDED.definition_zh,
         definition_en = EXCLUDED.definition_en,
         parts_of_speech = EXCLUDED.parts_of_speech,
         tags = EXCLUDED.tags,
         exchange = EXCLUDED.exchange,
         source_id = EXCLUDED.source_id,
         raw_data = EXCLUDED.raw_data,
         updated_at = NOW()`,
      [
        JSON.stringify(
          entries.map((entry) => ({
            headword: entry.headword,
            normalized: entry.normalized,
            phonetic_uk: entry.phoneticUk,
            definition_zh: entry.definitionZh,
            definition_en: entry.definitionEn,
            parts_of_speech: entry.partsOfSpeech,
            tags: entry.tags,
            exchange: { raw: entry.exchange },
            raw_data: entry.rawData,
          })),
        ),
      ],
    );
    const ids = await client.query<{ id: string; normalized_headword: string }>(
      `SELECT id::text, normalized_headword FROM dictionary_entries
        WHERE normalized_headword = ANY($1::text[])`,
      [entries.map((entry) => entry.normalized)],
    );
    const idByWord = new Map(ids.rows.map((row) => [row.normalized_headword, row.id]));
    const rawForms = entries.flatMap((entry) =>
      parseExchange(entry.exchange).map((form) => ({
        entry_id: idByWord.get(entry.normalized),
        form: form.form,
        normalized: normalize(form.form),
        relation: form.relation,
      })),
    );
    const forms = Array.from(
      new Map(
        rawForms.map((form) => [`${form.entry_id ?? ''}\u0000${form.normalized}`, form]),
      ).values(),
    );
    if (forms.length > 0) {
      await client.query(
        `INSERT INTO dictionary_forms(normalized_form, entry_id, form, relation)
         SELECT x.normalized, x.entry_id, x.form, x.relation
           FROM jsonb_to_recordset($1::jsonb)
             AS x(normalized text, entry_id bigint, form text, relation text)
          WHERE x.entry_id IS NOT NULL AND x.normalized <> ''
         ON CONFLICT (normalized_form, entry_id) DO UPDATE SET
           form = EXCLUDED.form, relation = EXCLUDED.relation`,
        [JSON.stringify(forms)],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const sourcePath = await ensureSource();
const checksum = await fileSha256(sourcePath);
const pool = new Pool({ connectionString: DATABASE_URL });
await pool.query(
  `INSERT INTO dictionary_sources(id, version, license, attribution)
   VALUES ('ecdict', $1, 'MIT', $2)
   ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version,
     license = EXCLUDED.license, attribution = EXCLUDED.attribution, imported_at = NOW()`,
  [VERSION, `ECDICT ${VERSION} (skywind3000), SHA-256 ${checksum}`],
);
const parser = createReadStream(sourcePath).pipe(
  parse({
    columns: true,
    bom: true,
    relax_quotes: true,
    relax_column_count: true,
    skip_empty_lines: true,
  }),
);
let batch: CsvRow[] = [];
let total = 0;
for await (const record of parser) {
  batch.push(record as CsvRow);
  if (batch.length < 1000) continue;
  await importBatch(pool, batch);
  total += batch.length;
  batch = [];
  if (total % 10_000 === 0) console.info(`已导入 ${total.toLocaleString()} 条词典记录`);
}
if (batch.length > 0) {
  await importBatch(pool, batch);
  total += batch.length;
}
await pool.end();
console.info(`ECDICT 导入完成：${total.toLocaleString()} 条；SHA-256 ${checksum}`);
