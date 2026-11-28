import { readFile, readdir } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';

const DEFAULT_DATABASE_URL =
  'postgresql://happyenglish:happyenglish_dev@127.0.0.1:5433/happyenglish';
const MIGRATIONS_DIRECTORY = resolve(import.meta.dirname, '../migrations');

let pool: Pool | undefined;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL || DEFAULT_DATABASE_URL });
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
