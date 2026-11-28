import { readFile, readdir } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { Pool, types, type PoolClient } from 'pg';

const DEFAULT_DATABASE_URL =
  'postgresql://happyenglish:happyenglish_dev@127.0.0.1:5433/happyenglish';
const MIGRATIONS_DIRECTORY = resolve(import.meta.dirname, '../migrations');

// DATE（oid 1082）列原样返回 'YYYY-MM-DD' 字符串。pg 默认会把它解析成本机时区的 Date，
// 再序列化就可能差一天；练习模块的“按天”数据一律用客户端本地日期字符串。
types.setTypeParser(types.builtins.DATE, (value) => value);
// DATE[]（oid 1182）同理：按 TEXT[]（oid 1009）解析成字符串数组，避免 array_agg(local_date) 差一天。
// pg-types 只把标量类型列进 TypeId 枚举，数组 oid 需要断言。
type PgTypeId = Parameters<typeof types.getTypeParser>[0];
const DATE_ARRAY_OID = 1182 as PgTypeId;
const TEXT_ARRAY_OID = 1009 as PgTypeId;
types.setTypeParser(
  DATE_ARRAY_OID,
  types.getTypeParser(TEXT_ARRAY_OID) as (value: string) => unknown,
);

let pool: Pool | undefined;

export function getPool(): Pool {
  if (!pool) {
    // 首次列出词书时 8 本内置书各占一个连接并行生成，默认上限 10 太紧。
    pool = new Pool({
      connectionString: process.env.DATABASE_URL || DEFAULT_DATABASE_URL,
      max: 20,
    });
  }
  return pool;
}

export async function withTransaction<T>(
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function runMigrations(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
    );
    const files = (await readdir(MIGRATIONS_DIRECTORY))
      .filter((file) => /^\d{3}_.+\.sql$/.test(file))
      .sort((left, right) => left.localeCompare(right));

    for (const file of files) {
      const version = basename(file, '.sql');
      const applied = await client.query<{ version: string }>(
        'SELECT version FROM schema_migrations WHERE version = $1',
        [version],
      );
      if (applied.rowCount) continue;

      const migrationFile = resolve(MIGRATIONS_DIRECTORY, file);
      const migration = await readFile(migrationFile, 'utf8');
      const up = migration.split('-- migrate down')[0]?.replace('-- migrate up', '').trim();
      if (!up) throw new Error(`迁移脚本无有效 up 段: ${migrationFile}`);

      await client.query('BEGIN');
      try {
        await client.query(up);
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [version]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    client.release();
  }
}
