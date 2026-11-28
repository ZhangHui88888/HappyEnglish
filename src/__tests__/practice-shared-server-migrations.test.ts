import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { types } from 'pg';
import { describe, expect, it } from 'vitest';
// Importing the module is what registers the DATE parser.
import '../../server/database';

const UP_MARKER = '-- migrate up';
const DOWN_MARKER = '-- migrate down';
const PRACTICE_MIGRATIONS = [
  '005_create_practice_core.sql',
  '006_create_practice_listening.sql',
  '007_create_practice_plan.sql',
];

function readMigration(file: string): string {
  return readFileSync(resolve(import.meta.dirname, '../../migrations', file), 'utf8');
}

/** The same split the migration runner in server/database.ts performs. */
function sections(sql: string): { up: string; down: string } {
  const [before = '', after = ''] = sql.split(DOWN_MARKER);
  return { up: before.replace(UP_MARKER, '').trim(), down: after.trim() };
}

function statements(sql: string): string[] {
  return sql
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);
}

function names(sql: string, pattern: RegExp): string[] {
  return [...sql.matchAll(pattern)].map((match) => match[1] ?? '');
}

describe.each(PRACTICE_MIGRATIONS)('migration %s', (file) => {
  const sql = readMigration(file);
  const { up, down } = sections(sql);

  it('has exactly one up marker, on the first line, and one down marker', () => {
    expect(sql.startsWith(`${UP_MARKER}\n`)).toBe(true);
    expect(sql.split(UP_MARKER)).toHaveLength(2);
    expect(sql.split(DOWN_MARKER)).toHaveLength(2);
    expect(sql.indexOf(UP_MARKER)).toBeLessThan(sql.indexOf(DOWN_MARKER));
  });

  it('can run inside the transaction the migration runner opens', () => {
    expect(sql).not.toMatch(/concurrently/i);
    expect(up).not.toMatch(/\b(BEGIN|COMMIT|ROLLBACK)\b/i);
  });

  it('is plain LF text without a byte-order mark', () => {
    expect(sql).not.toContain('\r');
    expect(sql.charCodeAt(0)).not.toBe(0xfeff);
    expect(sql.endsWith('\n')).toBe(true);
  });

  it('creates tables in the up section and only removes things in the down section', () => {
    expect(names(up, /CREATE TABLE (\w+)/g).length).toBeGreaterThan(0);
    expect(up).not.toMatch(/\bDROP\b/i);
    for (const statement of statements(down)) {
      expect(statement).toMatch(
        /^(DROP TABLE IF EXISTS \w+|DROP INDEX IF EXISTS \w+|ALTER TABLE IF EXISTS \w+ DROP CONSTRAINT IF EXISTS \w+)$/,
      );
    }
  });

  it('drops every table it creates, in reverse order', () => {
    const created = names(up, /CREATE TABLE (\w+)/g);
    const dropped = names(down, /DROP TABLE IF EXISTS (\w+)/g);
    expect(dropped).toEqual([...created].reverse());
  });
});

describe('the DATE type parser registered by server/database', () => {
  it('returns DATE values as the YYYY-MM-DD string PostgreSQL sent', () => {
    const parseDate = types.getTypeParser(types.builtins.DATE) as (value: string) => unknown;
    expect(parseDate('2026-11-27')).toBe('2026-11-27');
    expect(parseDate('2028-02-29')).toBe('2028-02-29');
  });

  it('returns DATE[] values as arrays of YYYY-MM-DD strings', () => {
    const dateArrayOid = 1182 as Parameters<typeof types.getTypeParser>[0];
    const parseDates = types.getTypeParser(dateArrayOid) as (value: string) => unknown;
    expect(parseDates('{2026-11-27,2026-11-28,NULL}')).toEqual(['2026-11-27', '2026-11-28', null]);
    expect(parseDates('{}')).toEqual([]);
  });

  it('leaves timestamps as Date objects', () => {
    const parseTimestamp = types.getTypeParser(types.builtins.TIMESTAMPTZ) as (
      value: string,
    ) => unknown;
    const parsed = parseTimestamp('2026-11-27 10:00:00+00');
    expect(parsed).toBeInstanceOf(Date);
    expect((parsed as Date).toISOString()).toBe('2026-11-27T10:00:00.000Z');
  });
});
