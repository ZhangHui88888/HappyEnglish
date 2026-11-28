<script setup lang="ts">
/** The newest generated story: its text, then "save", and after saving the ways to practise it. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { PracticeStory, StoryInput } from 'src/models/practice-plan';
import StoryListenActions from './StoryListenActions.vue';
import StoryTextPreview from './StoryTextPreview.vue';

defineProps<{
  draft: StoryInput;
  saved?: PracticeStory | undefined;
  saving: boolean;
}>();

const emit = defineEmits<{ save: [] }>();

const { t } = useI18n();
</script>

<template>
  <article class="story-draft">
    <header class="story-draft__header">
      <h3 class="story-draft__title" lang="en">{{ draft.title }}</h3>
      <p v-if="draft.modelName" class="story-draft__meta">
        {{ t('practice.stories.writer.writtenBy', { model: draft.modelName }) }}
      </p>
    </header>
    <StoryTextPreview :sentences="draft.sentences" :words="draft.words" />
    <footer v-if="saved" class="story-draft__footer">
      <p class="story-draft__saved" role="status">
        <i class="pi pi-check-circle" aria-hidden="true" />
        {{ t('practice.stories.writer.saved') }}
      </p>
      <StoryListenActions v-if="saved.materialId !== undefined" :material-id="saved.materialId" />
    </footer>
    <footer v-else class="story-draft__footer">
      <Button
        icon="pi pi-save"
        :label="t('practice.stories.writer.save')"
        :loading="saving"
        @click="emit('save')"
      />
    </footer>
  </article>
</template>

<style scoped>
.story-draft {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--ui-card);
}

.story-draft__header {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.story-draft__title {
  margin: 0;
  overflow-wrap: anywhere;
  color: rgb(var(--ui-ink));
  font-size: 1.1rem;
  font-weight: 650;
  line-height: 1.4;
}

.story-draft__meta {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.story-draft__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--ui-border);
}

.story-draft__saved {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  color: var(--color-success);
  font-size: 0.875rem;
}
</style>
