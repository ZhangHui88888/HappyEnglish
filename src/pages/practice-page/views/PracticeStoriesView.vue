<script setup lang="ts">
/**
 * AI stories (`/practice/stories`, SPEC 6.17): a story written from chosen words that becomes
 * a listening material, the saved stories, and AI example sentences for the words of a
 * chapter. `?words=a,b,c` fills the word list; `?examples=<bookId>:<chapterId>` opens that
 * chapter in the example section, which then comes first. The URL follows the word list and
 * the chosen chapter, so Back and a reload keep them.
 */
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { resolvePracticeModel } from 'src/services/ai/tasks/practice-ai-task';
import StoriesListSection from '../stories/StoriesListSection.vue';
import StoriesModelNotice from '../stories/StoriesModelNotice.vue';
import StoryExamplesSection from '../stories/StoryExamplesSection.vue';
import StoryWriterSection from '../stories/StoryWriterSection.vue';
import { parseStoriesQuery } from '../stories/stories-query';
import { useStoriesRuns } from '../stories/useStoriesRuns';
import { useStoriesUrl } from '../stories/useStoriesUrl';

const query = parseStoriesQuery(useRoute().query);
const { writer, examples } = useStoriesRuns(query);
useStoriesUrl(writer, examples);
const examplesFirst = query.examples !== undefined;

// Reading the model list from IndexedDB is quick; until it is known the AI buttons stay disabled.
const {
  data: model,
  loading: modelLoading,
  error: modelError,
  reload: reloadModel,
} = useAsyncResource(resolvePracticeModel);

const latestStory = computed(() => writer.saved.value);
</script>

<template>
  <div class="practice-stories">
    <PracticeAsyncState
      v-if="!modelLoading"
      :loading="false"
      :error="modelError"
      @retry="reloadModel"
    >
      <StoriesModelNotice v-if="!model" />
    </PracticeAsyncState>
    <StoryExamplesSection
      v-if="examplesFirst"
      class="practice-stories__panel"
      :run="examples"
      :model="model"
    />
    <StoryWriterSection class="practice-stories__panel" :run="writer" :model="model" />
    <StoriesListSection class="practice-stories__panel" :latest-story="latestStory" />
    <StoryExamplesSection
      v-if="!examplesFirst"
      class="practice-stories__panel"
      :run="examples"
      :model="model"
    />
  </div>
</template>

<style scoped>
.practice-stories {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.practice-stories__panel {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  min-width: 0;
  padding: 1.1rem 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.9rem;
  background: var(--ui-panel);
  box-shadow: var(--ui-shadow);
}

@media (max-width: 600px) {
  .practice-stories__panel {
    padding: 0.85rem 0.9rem;
    border-radius: 0.75rem;
  }
}
</style>
