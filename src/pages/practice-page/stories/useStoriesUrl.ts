import { watch } from 'vue';
import { useRoute } from 'vue-router';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { ExamplesRun } from './examples-run';
import { matchesStoriesQuery, storiesQueryOf } from './stories-query';
import type { StoryWriterRun } from './story-writer-run';

/**
 * Keeps the URL of the stories view in step with what is on screen: `?words=` holds the word
 * list of the story writer and `?examples=` the chapter of the example sentences. The history
 * entry is replaced, so going back to the page or reloading it brings both back.
 */
export function useStoriesUrl(writer: StoryWriterRun, examples: ExamplesRun): void {
  const route = useRoute();
  const { openView } = usePracticeNavigation();
  const path = route.path;
  watch(
    () => storiesQueryOf(writer.words.value, examples.target.value),
    (query) => {
      if (route.path === path && !matchesStoriesQuery(query, route.query)) {
        openView('stories', query, { replace: true });
      }
    },
    { immediate: true },
  );
}
