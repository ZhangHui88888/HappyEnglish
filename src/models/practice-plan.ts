export type PlanTaskType = 'vocabulary' | 'review' | 'listening' | 'typing' | 'custom';
export type PlanRepeatRule = 'once' | 'daily';

export interface PlanTaskResource {
  bookId?: number;
  /** 1-based chapter positions inside the book. */
  chapterPositions?: number[];
  materialId?: number;
}

export interface PlanTaskInput {
  title: string;
  taskType: PlanTaskType;
  startDate: string;
  endDate?: string;
  repeatRule: PlanRepeatRule;
  resource?: PlanTaskResource;
  note?: string;
  isTemplate?: boolean;
}

export interface PlanTask {
  id: number;
  title: string;
  taskType: PlanTaskType;
  startDate: string;
  endDate?: string;
  repeatRule: PlanRepeatRule;
  resource: PlanTaskResource;
  note: string;
  isTemplate: boolean;
  /** Set on tasks created by the generator. */
  planId?: string;
}

export interface PlanCompletion {
  taskId: number;
  date: string;
}

export interface PlanRange {
  tasks: PlanTask[];
  completions: PlanCompletion[];
  /** Vocabulary tasks whose chapters all have a completed session on that date. */
  doneHints: PlanCompletion[];
}

export interface PlanGenerateInput {
  bookId: number;
  startDate: string;
  /** Give exactly one of chaptersPerDay / targetDate. */
  chaptersPerDay?: number;
  targetDate?: string;
  fromChapterPosition?: number;
  /** Localised by the client; the chapter range is rendered by the UI from `resource`. */
  title: string;
  /** Present = also create one open-ended daily review task with this title. */
  reviewTitle?: string;
  replace?: boolean;
}

export interface PlanGenerateResult {
  planId: string;
  tasks: PlanTask[];
}

export type VocabTestKind = 'listening' | 'reading';

export interface VocabTestBand {
  band: number;
  asked: number;
  correct: number;
}

export interface VocabTest {
  id: number;
  kind: VocabTestKind;
  localDate: string;
  startedAt: string;
  finishedAt?: string;
  questionCount: number;
  correctCount: number;
  estimatedSize?: number;
  bands: VocabTestBand[];
}

export interface VocabTestQuestion {
  id: number;
  headword: string;
  options: string[];
}

export interface VocabTestRun {
  test: VocabTest;
  /** Without the answer key; empty when the test is finished. */
  questions: VocabTestQuestion[];
}

export interface VocabTestAnswer {
  questionId: number;
  /** Index into `options`, or null for "I don't know". */
  optionIndex: number | null;
}

export interface VocabTestResult {
  test: VocabTest;
  missed: Array<{ headword: string; meaning: string }>;
}

export interface StorySentence {
  en: string;
  zh: string;
}

export interface StoryInput {
  title: string;
  words: string[];
  sentences: StorySentence[];
  modelName: string;
}

export interface PracticeStory {
  id: number;
  title: string;
  words: string[];
  sentences: StorySentence[];
  modelName: string;
  materialId?: number;
  createdAt: string;
}
