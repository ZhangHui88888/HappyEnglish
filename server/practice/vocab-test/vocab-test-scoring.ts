/**
 * 词汇量测试的判分与估算（纯函数）：各段出题数 / 答对数、总答对数、词汇量估计和答错的词。
 */
import type {
  VocabTestAnswer,
  VocabTestBand,
  VocabTestResult,
} from '../../../src/models/practice-plan';
import { VOCAB_TEST_BAND_SIZE, type StoredVocabQuestion } from './vocab-test-questions';

/** 估计值取整到最近的 100。 */
const ESTIMATE_STEP = 100;

interface VocabTestScore {
  correctCount: number;
  /** 按段号升序，只含出过题的段。 */
  bands: VocabTestBand[];
  estimatedSize: number;
  /** 答错、选“不认识”和没作答的题，按出题顺序。 */
  missed: VocabTestResult['missed'];
}

/** 每题只认第一次作答；题号不属于本次测试的作答在查表时自然被忽略。 */
function firstChoices(answers: readonly VocabTestAnswer[]): Map<number, number | null> {
  const choices = new Map<number, number | null>();
  for (const { questionId, optionIndex } of answers) {
    if (!choices.has(questionId)) choices.set(questionId, optionIndex);
  }
  return choices;
}

/** Σ 各段（答对 / 出题 × 1000），四舍五入到 100；没有出题的段不计。 */
export function estimateVocabularySize(bands: readonly VocabTestBand[]): number {
  const total = bands.reduce(
    (sum, band) =>
      band.asked > 0 ? sum + (band.correct / band.asked) * VOCAB_TEST_BAND_SIZE : sum,
    0,
  );
  // 先用 toFixed 抹掉 2/3 × 1000 这类浮点尾差，正好落在 50 的边界上时才不会舍错方向。
  return Math.round(Number((total / ESTIMATE_STEP).toFixed(6))) * ESTIMATE_STEP;
}

/** 判分：选中正确下标才算对；“不认识”（null）和没作答都算错。 */
export function scoreVocabTest(
  questions: readonly StoredVocabQuestion[],
  answers: readonly VocabTestAnswer[],
): VocabTestScore {
  const choices = firstChoices(answers);
  const bands = new Map<number, VocabTestBand>();
  const missed: VocabTestScore['missed'] = [];
  for (const question of questions) {
    const band = bands.get(question.band) ?? { band: question.band, asked: 0, correct: 0 };
    bands.set(question.band, band);
    band.asked += 1;
    if (choices.get(question.id) === question.answer) {
      band.correct += 1;
    } else {
      missed.push({
        headword: question.headword,
        meaning: question.options[question.answer] ?? '',
      });
    }
  }
  const bandList = [...bands.values()].sort((left, right) => left.band - right.band);
  return {
    correctCount: questions.length - missed.length,
    bands: bandList,
    estimatedSize: estimateVocabularySize(bandList),
    missed,
  };
}
