import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import { sentenceTokens } from '../../../src/shared/sentence-diff';
import { splitEnglishSentences } from '../../text-learning';

/**
 * 精听材料的切句（纯函数）：splitEnglishSentences 切出的片段只在同一段落内合并——
 * 片段不足 3 个词、以小写字母开头、或上一片以缩写（Mr. Mrs. Ms. Dr. Prof. St. vs. etc. e.g. i.e.）
 * 结尾时并入上一句；段首的短片段并入下一片；不含字母和数字的片段丢弃。
 * 另外：朗读接口只接受 300 个字符以内的文本，超长的句子按分号、冒号、逗号、破折号、空格依次
 * 找断点拆开，保证每一句都能合成语音。
 */

const MIN_WORDS = 3;
/** 留出余量：朗读前的规范化会把 `…` 展开成 `...`、把破折号换成 `, `，文本会变长。 */
const MAX_SENTENCE_LENGTH = PRACTICE_LIMITS.speechTextLength - 50;
/** 断点之前至少要有这么多字符，免得拆出一截很短的前半句。 */
const MIN_FIRST_PART = 80;
const SPEAKABLE = /[A-Za-z0-9]/;
const STARTS_LOWER_CASE = /^[^A-Za-z0-9]*[a-z]/;
const ENDS_WITH_ABBREVIATION = /(?:^|[^A-Za-z])(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)\.$/i;
const WHITESPACE = /\s+/g;
/** 按优先级排列的断点；断开位置在匹配内容之后。 */
const BREAK_POINTS = [/[;:]\s/g, /,\s/g, /\s[—–-]\s|[—–]/g, /\s/g];

interface TextRange {
  start: number;
  end: number;
}

function wordCount(text: string): number {
  return sentenceTokens(text).length;
}

function joinsPrevious(
  text: string,
  previous: TextRange,
  piece: TextRange,
  isFirst: boolean,
): boolean {
  const previousText = text.slice(previous.start, previous.end);
  const pieceText = text.slice(piece.start, piece.end);
  return (
    wordCount(pieceText) < MIN_WORDS ||
    STARTS_LOWER_CASE.test(pieceText) ||
    ENDS_WITH_ABBREVIATION.test(previousText) ||
    (isFirst && wordCount(previousText) < MIN_WORDS)
  );
}

function lastBreak(window: string, pattern: RegExp): number {
  let cut = -1;
  for (const match of window.matchAll(pattern)) cut = match.index + match[0].length;
  return cut;
}

function cutPosition(text: string): number {
  const window = text.slice(0, MAX_SENTENCE_LENGTH + 1);
  for (const pattern of BREAK_POINTS) {
    const cut = lastBreak(window, pattern);
    if (cut >= MIN_FIRST_PART) return cut;
  }
  return MAX_SENTENCE_LENGTH;
}

/** 把超过朗读长度的句子拆成几段；不超长的原样返回。 */
export function splitLongSentence(sentence: string): string[] {
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > MAX_SENTENCE_LENGTH) {
    const cut = cutPosition(rest);
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** 一个段落的英文句子：切句、段内合并、丢弃无字母数字的片段、空白折叠成单个空格。 */
export function paragraphSentences(text: string): string[] {
  const pieces = splitEnglishSentences(text).filter((piece) => SPEAKABLE.test(piece.text));
  const merged: TextRange[] = [];
  for (const piece of pieces) {
    const previous = merged.at(-1);
    if (previous && joinsPrevious(text, previous, piece, merged.length === 1)) {
      previous.end = piece.end;
    } else {
      merged.push({ start: piece.start, end: piece.end });
    }
  }
  return merged.flatMap((range) =>
    splitLongSentence(text.slice(range.start, range.end).replace(WHITESPACE, ' ').trim()),
  );
}

/** 这段文本能否切出至少一句（含英文字母或数字）。 */
export function hasSpeakableText(text: string): boolean {
  return SPEAKABLE.test(text);
}
