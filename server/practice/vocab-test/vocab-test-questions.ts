/**
 * 词汇量测试的出题逻辑（纯函数，不碰数据库）：抽样行 → 题目与答案。
 * 题目连同答案存进 vocab_tests.questions；发给客户端前由 publicQuestions 去掉答案。
 */
import { parseSenses, shortDefinition } from '../../../src/shared/dictionary-format';

/** 每个词频段覆盖的名次数：第 n 段（从 1 起）是名次 (n − 1) × 1000 + 1 … n × 1000。 */
export const VOCAB_TEST_BAND_SIZE = 1000;
export const VOCAB_TEST_BAND_COUNT = 20;
/** 每段出题数：20 段 × 3 = 60 题。 */
const QUESTIONS_PER_BAND = 3;
/** 每段另抽只做干扰项的词数：60 题 × 3 = 180 个干扰项位置，200 个词留出撞车的余量。 */
const DISTRACTORS_PER_BAND = 10;
/** 抽样 SQL 的每段名额：每段前 3 个可用的词出题，其余进干扰项池。 */
export const VOCAB_TEST_SAMPLE_PER_BAND = QUESTIONS_PER_BAND + DISTRACTORS_PER_BAND;
const DISTRACTOR_COUNT = 3;
/** 选项数（正确释义 + 干扰项）；“不认识”不是选项，客户端提交 optionIndex: null。 */
export const VOCAB_TEST_OPTION_COUNT = DISTRACTOR_COUNT + 1;
/** ECDICT 的学科标签（“[计]”“[医]”）会暗示答案是专业词，从释义开头去掉。 */
const DOMAIN_TAG = /^\[[^\]]*\]\s*/;
/** 含拉丁字母的释义常常写出了原词或词元（“等于hamburger”“unspeak的过去分词”）或是缩写，不用。 */
const LATIN_LETTER = /[A-Za-z]/;

/** 返回 [0, 1) 的随机数；测试注入带种子的实现，生产用 Math.random。 */
export type RandomSource = () => number;

/** 抽样 SQL 的一行（按段号、段内随机名次排好序）。 */
export interface VocabTestSampleRow {
  id: string;
  headword: string;
  definition_zh: string;
  band: number;
}

/** 一个可用的测试词：出题词或干扰项词。 */
export interface VocabTestCandidate {
  entryId: number;
  headword: string;
  band: number;
  meaning: string;
}

/** 存进 vocab_tests.questions 的一题。 */
export interface StoredVocabQuestion {
  /** 题号：本次测试内从 1 起，按出题顺序。 */
  id: number;
  entryId: number;
  headword: string;
  band: number;
  options: string[];
  /** 正确选项在 options 里的下标；只留在服务端，绝不发给客户端。 */
  answer: number;
}

/**
 * 选项文字：第一个有内容的义项的前一两个释义（shortDefinition，最长 24 个字符），统一不带词性——
 * 词性会让人按词形（-tion、-ly）排除选项而不必认识这个词。不能用来出题时返回 ''。
 */
export function vocabMeaning(definition: string): string {
  const senses = parseSenses(definition).map(({ text }) => ({
    pos: '',
    text: text.replace(DOMAIN_TAG, ''),
  }));
  const meaning = shortDefinition(senses)?.text ?? '';
  return LATIN_LETTER.test(meaning) ? '' : meaning;
}

/** 第一个释义相同（“大的, 巨大的” 与 “大的”）就算撞车，不能出现在同一题里。 */
function meaningKey(meaning: string): string {
  return meaning.split(', ')[0] ?? meaning;
}

/** 按随机键排序的洗牌：同一个随机序列总得到同一个顺序。 */
function shuffled<T>(items: readonly T[], random: RandomSource): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((left, right) => left.key - right.key)
    .map(({ item }) => item);
}

/** 每段前 3 个可用的词出题，其余进干扰项池；算不出可用释义的词丢掉。 */
export function splitSample(rows: readonly VocabTestSampleRow[]): {
  words: VocabTestCandidate[];
  pool: VocabTestCandidate[];
} {
  const words: VocabTestCandidate[] = [];
  const pool: VocabTestCandidate[] = [];
  const askedPerBand = new Map<number, number>();
  for (const row of rows) {
    const meaning = vocabMeaning(row.definition_zh);
    if (!meaning) continue;
    const candidate = { entryId: Number(row.id), headword: row.headword, band: row.band, meaning };
    const asked = askedPerBand.get(row.band) ?? 0;
    if (asked < QUESTIONS_PER_BAND) {
      askedPerBand.set(row.band, asked + 1);
      words.push(candidate);
    } else {
      pool.push(candidate);
    }
  }
  return { words, pool };
}

/**
 * 按 order 的顺序挑 3 个与本题不撞车的干扰项：先只用还没在别的题里出现过的词，不够时才复用。
 * 挑中的词记进 used。
 */
function pickDistractors(
  word: VocabTestCandidate,
  order: readonly VocabTestCandidate[],
  used: Set<VocabTestCandidate>,
): string[] {
  const keys = new Set([meaningKey(word.meaning)]);
  const picked: string[] = [];
  for (const allowReuse of [false, true]) {
    for (const candidate of order) {
      if (picked.length === DISTRACTOR_COUNT) break;
      const key = meaningKey(candidate.meaning);
      const blocked = (used.has(candidate) && !allowReuse) || keys.has(key);
      if (blocked || candidate.headword === word.headword) continue;
      keys.add(key);
      used.add(candidate);
      picked.push(candidate.meaning);
    }
  }
  return picked;
}

/**
 * 出题：题目顺序随机；每题 = 正确释义 + 干扰项池里的 3 个释义（彼此、与正确释义都不撞车），
 * 洗牌后记下正确下标。凑不齐 3 个干扰项的词不出题（只在词典极小时发生）。
 */
export function buildVocabTestQuestions(
  words: readonly VocabTestCandidate[],
  pool: readonly VocabTestCandidate[],
  random: RandomSource = Math.random,
): StoredVocabQuestion[] {
  const order = shuffled(pool, random);
  const used = new Set<VocabTestCandidate>();
  const questions: StoredVocabQuestion[] = [];
  for (const word of shuffled(words, random)) {
    const distractors = pickDistractors(word, order, used);
    if (distractors.length < DISTRACTOR_COUNT) continue;
    const options = shuffled([word.meaning, ...distractors], random);
    questions.push({
      id: questions.length + 1,
      entryId: word.entryId,
      headword: word.headword,
      band: word.band,
      options,
      answer: options.indexOf(word.meaning),
    });
  }
  return questions;
}
