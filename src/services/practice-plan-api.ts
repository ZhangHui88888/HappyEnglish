import type {
  PlanCompletion,
  PlanGenerateInput,
  PlanGenerateResult,
  PlanRange,
  PlanTask,
  PlanTaskInput,
  PracticeStory,
  StoryInput,
  VocabTest,
  VocabTestAnswer,
  VocabTestKind,
  VocabTestResult,
  VocabTestRun,
} from 'src/models/practice-plan';
import { apiRequest, toQuery } from 'src/services/api-client';

const send = (method: 'POST' | 'PUT' | 'PATCH', body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

/** Client of `/api/practice` for the study plan, vocabulary tests and stories. */
export const PracticePlanApi = {
  // Study plan
  getPlanRange: (from: string, to: string): Promise<PlanRange> =>
    apiRequest(`/practice/plan/tasks${toQuery({ from, to })}`),
  listTemplates: (): Promise<{ tasks: PlanTask[] }> => apiRequest('/practice/plan/templates'),
  createTask: (input: PlanTaskInput): Promise<{ task: PlanTask }> =>
    apiRequest('/practice/plan/tasks', send('POST', input)),
  updateTask: (taskId: number, input: PlanTaskInput): Promise<{ task: PlanTask }> =>
    apiRequest(`/practice/plan/tasks/${taskId}`, send('PUT', input)),
  deleteTask: (taskId: number): Promise<void> =>
    apiRequest(`/practice/plan/tasks/${taskId}`, { method: 'DELETE' }),
  setCompletion: (
    taskId: number,
    date: string,
    completed: boolean,
  ): Promise<{ completion: PlanCompletion | null }> =>
    apiRequest(`/practice/plan/tasks/${taskId}/completion`, send('PUT', { date, completed })),
  generatePlan: (input: PlanGenerateInput): Promise<PlanGenerateResult> =>
    apiRequest('/practice/plan/generate', send('POST', input)),
  deleteGeneratedPlan: (planId: string): Promise<{ deleted: number }> =>
    apiRequest(`/practice/plan/generated/${encodeURIComponent(planId)}`, { method: 'DELETE' }),

  // Vocabulary test
  startVocabTest: (input: { kind: VocabTestKind; localDate: string }): Promise<VocabTestRun> =>
    apiRequest('/practice/vocab-tests', send('POST', input)),
  getVocabTest: (testId: number): Promise<VocabTestRun> =>
    apiRequest(`/practice/vocab-tests/${testId}`),
  finishVocabTest: (testId: number, answers: VocabTestAnswer[]): Promise<VocabTestResult> =>
    apiRequest(`/practice/vocab-tests/${testId}/finish`, send('POST', { answers })),
  /** `kind` narrows the list to one kind of test (servers without the filter list both). */
  listVocabTests: (
    query: { limit?: number; unfinished?: boolean; kind?: VocabTestKind } = {},
  ): Promise<{ tests: VocabTest[] }> =>
    apiRequest(
      `/practice/vocab-tests${toQuery({
        limit: query.limit,
        unfinished: query.unfinished ? 1 : undefined,
        kind: query.kind,
      })}`,
    ),

  // Stories
  createStory: (input: StoryInput): Promise<{ story: PracticeStory }> =>
    apiRequest('/practice/stories', send('POST', input)),
  listStories: (): Promise<{ stories: PracticeStory[] }> => apiRequest('/practice/stories'),
  getStory: (storyId: number): Promise<{ story: PracticeStory }> =>
    apiRequest(`/practice/stories/${storyId}`),
  rebuildStoryMaterial: (storyId: number): Promise<{ story: PracticeStory }> =>
    apiRequest(`/practice/stories/${storyId}/material`, send('POST', {})),
  deleteStory: (storyId: number): Promise<void> =>
    apiRequest(`/practice/stories/${storyId}`, { method: 'DELETE' }),
};
