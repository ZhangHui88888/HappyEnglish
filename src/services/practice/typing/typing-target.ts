/**
 * The typing run a session URL asks for (SPEC §7):
 * `/practice/session/typing?source=errors|chapter|material|custom&mode=normal|game[&book=&chapter=][&material=]`.
 */
import type { TypingTarget } from 'src/composables/practice/shared/usePracticeNavigation';

export type TypingSource = TypingTarget['source'];
export type TypingMode = TypingTarget['mode'];

export const TYPING_SOURCES: readonly TypingSource[] = ['errors', 'chapter', 'custom', 'material'];
export const TYPING_MODES: readonly TypingMode[] = ['normal', 'game'];

const ID_PATTERN = /^\d{1,15}$/;

/** The first value of a query parameter as a string, '' when it is missing. */
function queryText(value: unknown): string {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : '';
}

function positiveId(value: unknown): number | undefined {
  const text = queryText(value);
  const id = ID_PATTERN.test(text) ? Number(text) : 0;
  return id > 0 ? id : undefined;
}

const isSource = (value: string): value is TypingSource =>
  (TYPING_SOURCES as readonly string[]).includes(value);

const isMode = (value: string): value is TypingMode =>
  (TYPING_MODES as readonly string[]).includes(value);

function chapterTarget(mode: TypingMode, query: Record<string, unknown>): TypingTarget | undefined {
  const bookId = positiveId(query.book);
  const chapterId = positiveId(query.chapter);
  return bookId && chapterId ? { source: 'chapter', mode, bookId, chapterId } : undefined;
}

function materialTarget(
  mode: TypingMode,
  query: Record<string, unknown>,
): TypingTarget | undefined {
  const materialId = positiveId(query.material);
  return materialId ? { source: 'material', mode, materialId } : undefined;
}

/**
 * The run described by a route query, or `undefined` when the link is incomplete (unknown
 * source or mode, a chapter without book and chapter ids, a material without its id). A
 * missing mode means the normal mode.
 */
export function parseTypingTarget(query: Record<string, unknown>): TypingTarget | undefined {
  const source = queryText(query.source);
  const mode = queryText(query.mode) || 'normal';
  if (!isSource(source) || !isMode(mode)) return undefined;
  if (source === 'chapter') return chapterTarget(mode, query);
  if (source === 'material') return materialTarget(mode, query);
  return { source, mode };
}

/** Run-registry key of a target, for example `typing:chapter:normal:4:17:`. */
export function typingRunKey(target: TypingTarget): string {
  const ids = [target.bookId, target.chapterId, target.materialId].map((id) =>
    id === undefined ? '' : String(id),
  );
  return ['typing', target.source, target.mode, ...ids].join(':');
}
