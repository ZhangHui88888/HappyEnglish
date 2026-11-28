import { onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import {
  acquireRun,
  hasRun,
  releaseRun,
  type PracticeRun,
} from 'src/services/practice/shared/active-runs';
import { createExamplesRun, type ExamplesRun } from './examples-run';
import type { StoriesQuery } from './stories-query';
import { createStoryWriterRun, type StoryWriterRun } from './story-writer-run';

/** Registry keys of the two runs of the stories view. */
export const STORY_WRITER_RUN = 'stories:writer';
export const STORY_EXAMPLES_RUN = 'stories:examples';

/** The run under `key`; a new one is first set up from the URL. */
function acquireStoriesRun<T extends PracticeRun>(
  key: string,
  create: () => T,
  setUp: (run: T) => void,
): T {
  const isNew = !hasRun(key);
  const run = acquireRun(key, create);
  if (isNew) setUp(run);
  return run;
}

/**
 * The runs of the stories view. A layout switch re-creates the view on the same page and
 * finds them again; leaving the page releases them, which cancels a running AI request.
 */
export function useStoriesRuns(query: StoriesQuery): {
  writer: StoryWriterRun;
  examples: ExamplesRun;
} {
  const route = useRoute();
  const path = route.path;
  const writer = acquireStoriesRun(STORY_WRITER_RUN, createStoryWriterRun, (run) => {
    run.addWords(query.words);
  });
  const examples = acquireStoriesRun(STORY_EXAMPLES_RUN, createExamplesRun, (run) => {
    if (query.examples) run.select(query.examples);
  });
  onUnmounted(() => {
    if (route.path === path) return;
    releaseRun(STORY_WRITER_RUN);
    releaseRun(STORY_EXAMPLES_RUN);
  });
  return { writer, examples };
}
