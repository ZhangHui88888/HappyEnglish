import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { Pool } from 'pg';

const IPA_DICT_COMMIT = '43c3570eb3553bdd19fccd2bd0091534889af023';
const SOURCE_URL = `https://raw.githubusercontent.com/open-dict-data/ipa-dict/${IPA_DICT_COMMIT}/data/en_US.txt`;
const DEFAULT_PATH = resolve('data/import/ipa-dict-en_US.txt');
const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://happyenglish:happyenglish_dev@127.0.0.1:5433/happyenglish';

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function ensureSource(): Promise<string> {
  const explicit = argument('--source');
  if (explicit) return resolve(explicit);
  if (await Bun.file(DEFAULT_PATH).exists()) return DEFAULT_PATH;
  await mkdir(resolve('data/import'), { recursive: true });
  const response = await fetch(SOURCE_URL);
  if (!response.ok || !response.body) throw new Error(`IPA 数据下载失败：${response.status}`);
  await pipeline(
    response.body as unknown as NodeJS.ReadableStream,
    createWriteStream(DEFAULT_PATH, { flags: 'wx' }),
  );
  return DEFAULT_PATH;
}

const sourcePath = await ensureSource();
const hash = createHash('sha256');
for await (const chunk of createReadStream(sourcePath)) hash.update(chunk);
const checksum = hash.digest('hex');
const pool = new Pool({ connectionString: DATABASE_URL });
await pool.query(
  `INSERT INTO dictionary_sources(id, version, license, attribution)
   VALUES ('ipa-dict-en-us', $1, 'MIT', $2)
   ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version,
     license = EXCLUDED.license, attribution = EXCLUDED.attribution, imported_at = NOW()`,
  [
    IPA_DICT_COMMIT,
    `open-dict-data/ipa-dict en_US, commit ${IPA_DICT_COMMIT}, SHA-256 ${checksum}`,
  ],
);
const lines = createInterface({ input: createReadStream(sourcePath), crlfDelay: Infinity });
let words: string[] = [];
let ipas: string[] = [];
let total = 0;
async function flush(): Promise<void> {
  if (words.length === 0) return;
  await pool.query(
    `UPDATE dictionary_entries e SET phonetic_us = COALESCE(e.phonetic_us, incoming.ipa),
       updated_at = NOW()
       FROM (SELECT * FROM UNNEST($1::text[], $2::text[]) AS x(word, ipa)) incoming
      WHERE e.normalized_headword = incoming.word`,
    [words, ipas],
  );
  total += words.length;
  words = [];
  ipas = [];
}
for await (const line of lines) {
  const separator = line.indexOf('\t');
  if (separator <= 0) continue;
  words.push(line.slice(0, separator).normalize('NFKC').toLocaleLowerCase('en-US'));
  ipas.push(line.slice(separator + 1).trim());
  if (words.length >= 2000) await flush();
}
await flush();
await pool.end();
console.info(`美式 IPA 导入完成：处理 ${total.toLocaleString()} 条；SHA-256 ${checksum}`);
