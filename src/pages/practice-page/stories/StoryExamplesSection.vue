<script setup lang="ts">
/** "AI example sentences": pick a chapter, see how many words lack an example, write them in batches. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeChapterPicker from 'src/components/practice/PracticeChapterPicker.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { AIModel } from 'src/services/ai/types/ai-model';
import AiTaskProgress from './AiTaskProgress.vue';
import StoriesFailure from './StoriesFailure.vue';
import type { ExamplesRun } from './examples-run';

const props = defineProps<{
  run: ExamplesRun;
  /** The AI model to write with; without one nothing can be generated. */
  model?: AIModel | undefined;
}>();

const { t } = useI18n();
const { bookTitle, chapterTitle } = usePracticeLabels();

const loaded = computed(() => props.run.chapter.data.value);
const running = computed(() => props.run.running.value);
const missingCount = computed(() => loaded.value?.missing.length ?? 0);
const summary = computed(() => {
  const content = loaded.value;
  if (!content) return '';
  const chapter = `${bookTitle(content.book)} · ${chapterTitle(content.chapter)}`;
  return missingCount.value > 0
    ? t('practice.stories.examples.missing', {
        count: missingCount.value,
        total: content.total,
        chapter,
      })
    : t('practice.stories.examples.complete', { chapter });
});
const canStart = computed(
  () => props.model !== undefined && !running.value && missingCount.value > 0,
);
const progress = computed(() => props.run.progress.value);
const percent = computed(() =>
  progress.value.total > 0 ? Math.round((progress.value.done / progress.value.total) * 100) : 0,
);
const progressLabel = computed(() =>
  t('practice.stories.examples.progress', { ...progress.value }),
);
const resultText = computed(() => {
  const result = props.run.result.value;
  if (!result) return '';
  const { saved, skipped } = result;
  return t(`practice.stories.examples.result.${result.outcome}`, { saved, skipped });
});

const start = (): void => {
  if (props.model) void props.run.start(props.model);
};
</script>

<template>
  <section class="story-examples-section" :aria-label="t('practice.stories.examples.title')">
    <PracticeSectionHeader
      :title="t('practice.stories.examples.title')"
      :subtitle="t('practice.stories.examples.subtitle', { size: PRACTICE_LIMITS.aiExampleWords })"
    />
    <div
      class="story-examples__picker"
      :class="{ 'story-examples__picker--locked': running }"
      :inert="running"
    >
      <PracticeChapterPicker
        :book-id="run.bookId.value"
        :chapters="run.chapters.value"
        @update:book-id="run.setBookId"
        @update:chapters="run.setChapters"
      />
    </div>
    <p v-if="!run.target.value" class="story-examples__hint">
      {{ t('practice.stories.examples.choose') }}
    </p>
    <PracticeAsyncState
      v-else
      :loading="run.chapter.loading.value"
      :error="run.chapter.error.value"
      @retry="run.chapter.reload()"
    >
      <div class="story-examples__status">
        <p class="story-examples__summary">{{ summary }}</p>
        <Button
          v-if="missingCount > 0"
          icon="pi pi-sparkles"
          :label="t('practice.stories.examples.generate')"
          :disabled="!canStart"
          @click="start"
        />
      </div>
    </PracticeAsyncState>
    <AiTaskProgress
      v-if="running"
      :activity="run.activity"
      :label="progressLabel"
      :percent="percent"
      @cancel="run.cancel()"
    />
    <p v-if="resultText" class="story-examples__result" role="status">{{ resultText }}</p>
    <StoriesFailure
      v-if="run.failure.value !== undefined"
      :title="t('practice.stories.examples.error')"
      :error="run.failure.value"
    />
  </section>
</template>

<style scoped>
.story-examples__picker--locked {
  opacity: 0.6;
}

.story-examples__hint,
.story-examples__summary,
.story-examples__result {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.55;
}

.story-examples__hint {
  color: var(--ui-muted);
}

.story-examples__summary,
.story-examples__result {
  color: rgb(var(--ui-ink));
}

.story-examples__status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1rem;
}

.story-examples__result {
  padding: 0.55rem 0.75rem;
  border-radius: 0.5rem;
  background: var(--white-opacity-5);
}
</style>
