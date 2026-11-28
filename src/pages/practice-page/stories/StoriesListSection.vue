<script setup lang="ts">
/** "My stories": every saved story, newest first. */
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import type { PracticeStory } from 'src/models/practice-plan';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import StoryListItem from './StoryListItem.vue';

const props = defineProps<{
  /** A story just saved on this page; it is put at the top without a reload. */
  latestStory?: PracticeStory | undefined;
}>();

const { t } = useI18n();
const { data, loading, error, reload } = useAsyncResource(() => PracticePlanApi.listStories());

const stories = computed(() => data.value?.stories ?? []);

const setStories = (next: PracticeStory[]): void => {
  data.value = { stories: next };
};

watch(
  () => props.latestStory,
  (story) => {
    if (!story || !data.value || stories.value.some((item) => item.id === story.id)) return;
    setStories([story, ...stories.value]);
  },
);

const replaceStory = (story: PracticeStory): void => {
  setStories(stories.value.map((item) => (item.id === story.id ? story : item)));
};

const removeStory = (storyId: number): void => {
  setStories(stories.value.filter((item) => item.id !== storyId));
};
</script>

<template>
  <section class="story-list-section" :aria-label="t('practice.stories.list.title')">
    <PracticeSectionHeader
      :title="t('practice.stories.list.title')"
      :subtitle="t('practice.stories.list.subtitle')"
    />
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="stories.length === 0"
      :empty-text="t('practice.stories.list.empty')"
      @retry="reload"
    >
      <ul class="stories-list">
        <StoryListItem
          v-for="story in stories"
          :key="story.id"
          :story="story"
          @changed="replaceStory"
          @removed="removeStory"
        />
      </ul>
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.stories-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
