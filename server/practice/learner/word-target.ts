import type { PracticeWordSource } from '../../../src/models/practice';
import { toWordKey } from '../../../src/shared/practice-words';
import { getPool } from '../../database';
import { HttpError } from '../../http-helpers';
import { loadWordSourcesByKeys } from '../books/word-payload';
import type { WordTarget } from './learner-input';

/** 只知道拼写：没有词典词条、没有自定义释义，headword 就是 key。 */
function isBareSource(source: PracticeWordSource): boolean {
  return (
    source.entryId === undefined && !source.customDefinition && source.headword === source.wordKey
  );
}

async function entrySource(entryId: number): Promise<PracticeWordSource> {
  const { rows } = await getPool().query<{ word_key: string; headword: string }>(
    'SELECT normalized_headword AS word_key, headword FROM dictionary_entries WHERE id = $1::bigint',
    [entryId],
  );
  const row = rows[0];
  if (!row) throw new HttpError(404, 'word_not_found', '词典里没有这个词条');
  return { wordKey: row.word_key, headword: row.headword, entryId };
}

/**
 * 请求指定的那个词。entryId → 该词典词条（不存在时 404 word_not_found）；wordKey / headword →
 * 词书模块按 学习记录 → 词书条目 → 词典 → 只有 key 的顺序找到的来源；谁都不认识的 headword
 * 保留用户给的写法用于显示。
 */
export async function resolveWordSource(target: WordTarget): Promise<PracticeWordSource> {
  if ('entryId' in target) return entrySource(target.entryId);
  const wordKey = 'wordKey' in target ? target.wordKey : toWordKey(target.headword);
  const [source] = await loadWordSourcesByKeys([wordKey]);
  if ('headword' in target && (!source || isBareSource(source))) {
    return { wordKey, headword: target.headword };
  }
  return source ?? { wordKey, headword: wordKey };
}
