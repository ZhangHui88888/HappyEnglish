<script setup lang="ts">
/** "Story from your words": choose words, let the AI write, read the draft, save and practise it. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { AIModel } from 'src/services/ai/types/ai-model';
import AiTaskProgress from './AiTaskProgress.vue';
import StoriesFailure from './StoriesFailure.vue';
import StoryDraftCard from './StoryDraftCard.vue';
import StoryWordsEditor from './StoryWordsEditor.vue';
import type { StoryWriterRun } from './story-writer-run';

const props = defineProps<{
  run: StoryWriterRun;
  /** The AI model to write with; without one nothing can be generated. */
  model?: AIModel | undefined;
}>();

const { t } = useI18n();
const limits = PRACTICE_LIMITS.storyPromptWords;

const pending = computed(() => props.run.pending.value);
const canGenerate = computed(() => {
  const count = props.run.words.value.length;
  const enoughWords = count >= limits.min && count <= limits.max;
  return props.model !== undefined && pending.value === undefined && enoughWords;
});
const generateLabel = computed(() =>
  props.run.draft.value
    ? t('practice.stories.writer.regenerate')
    : t('practice.stories.writer.generate'),
);
const failureTitle = computed(() =>
  props.run.failure.value?.step === 'save'
    ? t('practice.stories.writer.saveFailed')
    : t('practice.stories.writer.generateFailed'),
);

const generate = (): void => {
  if (props.model) void props.run.generate(props.model);
};

const save = (): void => {
  void props.run.save();
};
</script>

<template>
  <section class="story-writer-section" :aria-label="t('practice.stories.writer.title')">
    <PracticeSectionHeader
      :title="t('practice.stories.writer.title')"
      :subtitle="t('practice.stories.writer.subtitle', { min: limits.min, max: limits.max })"
    />
    <StoryWordsEditor :run="run" :disabled="pending !== undefined" />
    <div class="story-writer__actions">
      <Button
        icon="pi pi-sparkles"
        :label="generateLabel"
        :disabled="!canGenerate"
        @click="generate"
      />
    </div>
    <AiTaskProgress
      v-if="pending === 'generate'"
      :activity="run.activity"
      :label="t('practice.stories.writer.generating')"
      @cancel="run.cancel()"
    />
    <StoriesFailure
      v-if="run.failure.value"
      :title="failureTitle"
      :error="run.failure.value.error"
    />
    <StoryDraftCard
      v-if="run.draft.value"
      :draft="run.draft.value"
      :saved="run.saved.value"
      :saving="pending === 'save'"
      @save="save"
    />
  </section>
</template>

<style scoped>
.story-writer__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
