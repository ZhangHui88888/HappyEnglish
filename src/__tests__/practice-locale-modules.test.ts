import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import { APP_LOCALES } from 'src/constants/languages';

/**
 * One test per module of the `practice` namespace, so that every owner can check
 * their own module while the others are still being written:
 *   bun run test src/__tests__/practice-locale-modules.test.ts -t <module>
 * The modules are loaded lazily for the same reason.
 */
const MODULES = [
  'common',
  'apiErrors',
  'hub',
  'books',
  'session',
  'settings',
  'mistakes',
  'review',
  'listening',
  'drills',
  'typing',
  'stats',
  'plan',
  'test',
  'stories',
  'vocabulary',
  'listeningSession',
] as const;

const REFERENCE_LOCALE = 'en-US';
/** fallow reports a clone group once two files share 25 property lines (50 tokens). */
const CLONE_RUN_LIMIT = 25;
const PLACEHOLDER = /\{[A-Za-z][A-Za-z0-9]*\}/g;

// import.meta.glob only accepts literals, so the two patterns are spelled out twice.
const moduleLoaders = import.meta.glob<unknown>(
  ['../i18n/*/practice/*.ts', '!../i18n/*/practice/index.ts'],
  { import: 'default' },
);
const sourceLoaders = import.meta.glob<string>(
  ['../i18n/*/practice/*.ts', '!../i18n/*/practice/index.ts'],
  { query: '?raw', import: 'default' },
);
const i18n = createI18n({ legacy: false, locale: REFERENCE_LOCALE, messages: {} });

type Leaves = Map<string, string>;
type Report = (problem: string) => void;

function modulePath(locale: string, moduleName: string): string {
  return `../i18n/${locale}/practice/${moduleName}.ts`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Flattens a message tree to `a.b.0` → text; arrays are keyed by index. */
function collectLeaves(value: unknown, path: string, leaves: Leaves, report: Report): void {
  if (typeof value === 'string') {
    leaves.set(path, value);
  } else if (Array.isArray(value)) {
    value.forEach((entry, index) => collectLeaves(entry, `${path}.${index}`, leaves, report));
  } else if (isRecord(value)) {
    for (const [key, entry] of Object.entries(value)) {
      collectLeaves(entry, path === '' ? key : `${path}.${key}`, leaves, report);
    }
  } else {
    report(`${path}: only strings, arrays and objects are allowed`);
  }
}

/** The distinct placeholders of a message (a plural message repeats them in every case). */
function placeholdersOf(value: string): string {
  return [...new Set(value.match(PLACEHOLDER) ?? [])].sort().join(' ');
}

/** The cases of a plural message (`'{count} word | {count} words'`); one case otherwise. */
function pluralCases(value: string): string[] {
  return value.split('|').map((part) => part.trim());
}

/** Plural syntax is allowed with two or three non-empty cases that share their placeholders. */
function pluralProblem(value: string): string | undefined {
  const cases = pluralCases(value);
  if (cases.length === 1) return undefined;
  const sameNames = cases.every((part) => placeholdersOf(part) === placeholdersOf(cases[0] ?? ''));
  return cases.length <= 3 && cases.every((part) => part !== '') && sameNames
    ? undefined
    : 'has "|" that is not 2–3 plural cases with the same placeholders';
}

/** The text vue-i18n must produce when every placeholder `{name}` is given the value `[name]`. */
function renderedText(value: string): string {
  return value.replace(PLACEHOLDER, (token) => `[${token.slice(1, -1)}]`);
}

function compileProblem(value: string): string | undefined {
  try {
    const literal = pluralCases(value).every((part) => {
      const names = (part.match(PLACEHOLDER) ?? []).map((token) => token.slice(1, -1));
      const params = Object.fromEntries(names.map((name) => [name, `[${name}]`]));
      return i18n.global.rt(part, params) === renderedText(part);
    });
    return literal ? undefined : 'is not rendered literally by vue-i18n';
  } catch {
    return 'is rejected by the vue-i18n message compiler';
  }
}

function valueProblems(value: string): string[] {
  const problems: string[] = [];
  if (value.trim() === '') problems.push('is empty');
  const plural = pluralProblem(value);
  if (plural) problems.push(plural);
  if (value.includes('@')) problems.push('contains "@"');
  if (/[{}]/.test(value.replace(PLACEHOLDER, ''))) {
    problems.push('has an unbalanced "{" or a placeholder that is not a plain name');
  }
  if (/<\/?[A-Za-z][^>]*>/.test(value)) problems.push('contains an HTML tag');
  const compile = problems.length === 0 ? compileProblem(value) : undefined;
  if (compile) problems.push(compile);
  return problems;
}

function compareWithReference(leaves: Leaves, reference: Leaves, report: Report): void {
  const missing = [...reference.keys()].filter((key) => !leaves.has(key));
  const unknown = [...leaves.keys()].filter((key) => !reference.has(key));
  if (missing.length > 0) report(`keys missing: ${missing.join(', ')}`);
  if (unknown.length > 0) report(`keys not in ${REFERENCE_LOCALE}: ${unknown.join(', ')}`);
  for (const [key, value] of leaves) {
    for (const problem of valueProblems(value)) report(`${key} ${problem}`);
    const expected = reference.get(key);
    if (expected !== undefined && placeholdersOf(value) !== placeholdersOf(expected)) {
      report(
        `${key} must use the placeholders of ${REFERENCE_LOCALE}: ${placeholdersOf(expected)}`,
      );
    }
  }
}

/** Lines that carry tokens; like fallow, skips blank lines, comments and pure punctuation. */
function significantLines(source: string): string[] {
  return source
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line) && !line.startsWith('//'));
}

/** Length of the longest block of consecutive lines that both files contain. */
function longestSharedRun(left: string[], right: string[]): number {
  let longest = 0;
  let previous = new Array<number>(right.length + 1).fill(0);
  for (const line of left) {
    const current = new Array<number>(right.length + 1).fill(0);
    right.forEach((other, index) => {
      if (line !== other) return;
      const run = (previous[index] ?? 0) + 1;
      current[index + 1] = run;
      longest = Math.max(longest, run);
    });
    previous = current;
  }
  return longest;
}

function cloneProblems(sources: Map<string, string[]>, moduleName: string): string[] {
  const problems: string[] = [];
  const locales = [...sources.keys()];
  locales.forEach((left, index) => {
    for (const right of locales.slice(index + 1)) {
      const run = longestSharedRun(sources.get(left) ?? [], sources.get(right) ?? []);
      if (run >= CLONE_RUN_LIMIT) {
        problems.push(`${left} and ${right} share ${run} consecutive lines in ${moduleName}.ts`);
      }
    }
  });
  return problems;
}

describe('practice locale modules', () => {
  it.each(MODULES)('%s', async (moduleName) => {
    const problems: string[] = [];
    const catalogs = new Map<string, Leaves>();
    const sources = new Map<string, string[]>();

    for (const locale of APP_LOCALES) {
      const loadModule = moduleLoaders[modulePath(locale, moduleName)];
      const loadSource = sourceLoaders[modulePath(locale, moduleName)];
      if (!loadModule || !loadSource) {
        problems.push(`${locale}: ${moduleName}.ts is missing`);
        continue;
      }
      const messages = await loadModule().catch((cause: unknown) => cause);
      const leaves: Leaves = new Map();
      if (messages instanceof Error) {
        problems.push(`${locale}: ${moduleName}.ts cannot be loaded (${messages.message})`);
      } else if (isRecord(messages)) {
        collectLeaves(messages, '', leaves, (problem) => problems.push(`${locale}: ${problem}`));
      } else {
        problems.push(`${locale}: the default export of ${moduleName}.ts must be an object`);
      }
      catalogs.set(locale, leaves);
      sources.set(locale, significantLines(await loadSource()));
    }

    const reference = catalogs.get(REFERENCE_LOCALE) ?? new Map<string, string>();
    if (reference.size === 0) problems.push(`${REFERENCE_LOCALE}: the module has no messages`);
    for (const [locale, leaves] of catalogs) {
      compareWithReference(leaves, reference, (problem) => problems.push(`${locale}: ${problem}`));
    }
    problems.push(...cloneProblems(sources, moduleName));

    expect(problems).toEqual([]);
  });

  it('namespace is registered in all nine locales', async () => {
    const { default: messages } = await import('src/i18n');
    const expectedFiles = APP_LOCALES.flatMap((locale) =>
      MODULES.map((moduleName) => modulePath(locale, moduleName)),
    );
    expect(Object.keys(moduleLoaders).sort()).toEqual(expectedFiles.sort());

    for (const locale of APP_LOCALES) {
      const namespace = messages[locale].practice;
      expect(Object.keys(namespace), locale).toEqual([...MODULES]);
      for (const moduleName of MODULES) {
        const loaded = await moduleLoaders[modulePath(locale, moduleName)]?.();
        expect(namespace[moduleName], `${locale}: ${moduleName}`).toBe(loaded);
      }
      expect(messages[locale].workbench.practice.trim(), locale).not.toBe('');
    }
  });

  it('every client error code has a message', async () => {
    const { PRACTICE_ERROR_CODES } = await import('src/services/practice-error');
    const messages = await moduleLoaders[modulePath(REFERENCE_LOCALE, 'apiErrors')]?.();
    const keys = isRecord(messages) ? Object.keys(messages) : [];
    expect(keys.sort()).toEqual([...PRACTICE_ERROR_CODES].sort());
  });
});
