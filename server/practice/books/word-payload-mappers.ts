import { WORD_STEP_MODES } from '../../../src/constants/practice';
import type {
  LearnerWordItem,
  LearnerWordState,
  PracticeWord,
  PracticeWordSource,
  WordBookRef,
  WordChapterRef,
  WordExample,
  WordSense,
  WordStepMode,
} from '../../../src/models/practice';
import {
  normalizePhonetic,
  parseSenses,
  shortDefinition,
} from '../../../src/shared/dictionary-format';
import { splitSyllables } from './syllables';
import type { DictionaryRow, LearnerItemRow, SourceRow } from './word-payload-queries';

/** Pure mapping of query rows to the payload types (SPEC 6.4). */

type PhoneticRow = Pick<DictionaryRow, 'phonetic_uk' | 'phonetic_us'>;

export function toWordSource(row: SourceRow): PracticeWordSource {
  const customDefinition = row.custom_definition?.trim();
  return {
    wordKey: row.word_key,
    headword: row.headword,
    ...(row.entry_id !== null ? { entryId: row.entry_id } : {}),
    ...(customDefinition ? { customDefinition } : {}),
  };
}

/** A non-empty custom meaning wins over the dictionary definition (SPEC 6.2); '' when neither. */
function definitionText(
  custom: string | null | undefined,
  dictionary: string | null | undefined,
): string {
  const own = custom?.trim();
  if (own) return own;
  return (dictionary ?? '').replace(/\r\n?/g, '\n').trim();
}

/** Part of speech plus the first one or two senses, at most 24 characters. */
export function shortSense(definition: string): WordSense | undefined {
  return shortDefinition(parseSenses(definition));
}

function phoneticFields(
  row: PhoneticRow | undefined,
): Pick<PracticeWord, 'phoneticUk' | 'phoneticUs'> {
  const phoneticUk = normalizePhonetic(row?.phonetic_uk);
  const phoneticUs = normalizePhonetic(row?.phonetic_us);
  return { ...(phoneticUk ? { phoneticUk } : {}), ...(phoneticUs ? { phoneticUs } : {}) };
}

function partsOfSpeech(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((part): part is string => typeof part === 'string');
}

function isoTimestamp(value: Date | string): string {
  return new Date(value).toISOString();
}

export function toPracticeWord(
  source: PracticeWordSource,
  entry: DictionaryRow | undefined,
  example: WordExample | undefined,
  state: LearnerWordState,
): PracticeWord {
  const definition = definitionText(source.customDefinition, entry?.definition_zh);
  const senses = parseSenses(definition);
  const short = shortDefinition(senses);
  const entryId = source.entryId ?? entry?.id;
  return {
    wordKey: source.wordKey,
    headword: source.headword,
    ...(entryId !== undefined ? { entryId } : {}),
    ...phoneticFields(entry),
    partsOfSpeech: partsOfSpeech(entry?.parts_of_speech),
    definition,
    senses,
    ...(short ? { shortDefinition: short } : {}),
    syllables: splitSyllables(source.headword),
    ...(example ? { example } : {}),
    state,
  };
}

function wrongBookRef(row: LearnerItemRow): WordBookRef | undefined {
  if (row.wrong_book_id === null || row.wrong_book_kind === null) return undefined;
  return {
    id: row.wrong_book_id,
    kind: row.wrong_book_kind,
    title: row.wrong_book_title ?? '',
    ...(row.wrong_book_key ? { builtinKey: row.wrong_book_key } : {}),
  };
}

function wrongChapterRef(row: LearnerItemRow): WordChapterRef | undefined {
  if (row.wrong_chapter_id === null || row.wrong_chapter_position === null) return undefined;
  return {
    id: row.wrong_chapter_id,
    position: row.wrong_chapter_position,
    ...(row.wrong_chapter_title ? { title: row.wrong_chapter_title } : {}),
  };
}

function isStepMode(mode: string | null): mode is WordStepMode {
  return mode !== null && (WORD_STEP_MODES as readonly string[]).includes(mode);
}

type LastWrongFields = Pick<
  LearnerWordItem,
  | 'lastWrongAt'
  | 'lastWrongDate'
  | 'lastWrongInput'
  | 'lastWrongMode'
  | 'lastWrongBook'
  | 'lastWrongChapter'
>;

function lastWrongFields(row: LearnerItemRow): LastWrongFields {
  const book = wrongBookRef(row);
  const chapter = wrongChapterRef(row);
  return {
    ...(row.last_wrong_at ? { lastWrongAt: isoTimestamp(row.last_wrong_at) } : {}),
    ...(row.last_wrong_date ? { lastWrongDate: row.last_wrong_date } : {}),
    ...(row.last_wrong_input ? { lastWrongInput: row.last_wrong_input } : {}),
    ...(isStepMode(row.last_wrong_mode) ? { lastWrongMode: row.last_wrong_mode } : {}),
    ...(book ? { lastWrongBook: book } : {}),
    ...(chapter ? { lastWrongChapter: chapter } : {}),
  };
}

export function toLearnerWordItem(row: LearnerItemRow, state: LearnerWordState): LearnerWordItem {
  const definition = definitionText(row.custom_definition, row.definition_zh);
  const short = shortSense(definition);
  return {
    wordKey: row.word_key,
    headword: row.headword,
    ...(row.entry_id !== null ? { entryId: row.entry_id } : {}),
    ...phoneticFields(row),
    definition,
    ...(short ? { shortDefinition: short } : {}),
    state,
    ...lastWrongFields(row),
    ...(row.favorited_at ? { favoritedAt: isoTimestamp(row.favorited_at) } : {}),
    ...(row.mastered_at ? { masteredAt: isoTimestamp(row.mastered_at) } : {}),
  };
}
