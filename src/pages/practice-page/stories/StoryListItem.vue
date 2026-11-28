<script setup lang="ts">
/** One saved story: words, date, model; read it, practise it, recreate its material, delete it. */
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { useConfirm } from 'primevue/useconfirm';
import type { PracticeStory } from 'src/models/practice-plan';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import StoriesFailure from './StoriesFailure.vue';
import StoryListenActions from './StoryListenActions.vue';
import StoryTextPreview from './StoryTextPreview.vue';

type StoryAction = 'rebuild' | 'delete';

const props = defineProps<{ story: PracticeStory }>();

const emit = defineEmits<{ changed: [story: PracticeStory]; removed: [storyId: number] }>();

const { t, locale } = useI18n();
const confirm = useConfirm();
const open = ref(false);
const busy = ref<StoryAction>();
const failure = shallowRef<{ action: StoryAction; error: unknown }>();

const titleId = computed(() => `practice-story-${String(props.story.id)}`);
const meta = computed(() => {
  const created = new Date(props.story.createdAt);
  const date = Number.isNaN(created.getTime())
    ? ''
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(created);
  const sentences = t('practice.common.units.sentences', { count: props.story.sentences.length });
  return [date, sentences, props.story.modelName].filter((part) => part !== '').join(' · ');
});
const toggleLabel = computed(() =>
  open.value ? t('practice.stories.list.hide') : t('practice.stories.list.read'),
);
const failureTitle = computed(() =>
  failure.value?.action === 'delete'
    ? t('practice.stories.list.deleteFailed')
    : t('practice.stories.list.rebuildFailed'),
);

async function perform(action: StoryAction, task: () => Promise<void>): Promise<void> {
  busy.value = action;
  failure.value = undefined;
  try {
    await task();
  } catch (error) {
    failure.value = { action, error };
  } finally {
    busy.value = undefined;
  }
}

const rebuild = (): void => {
  void perform('rebuild', async () => {
    const { story } = await PracticePlanApi.rebuildStoryMaterial(props.story.id);
    emit('changed', story);
  });
};

const remove = (): void => {
  confirm.require({
    group: 'practice',
    defaultFocus: 'reject',
    header: t('practice.stories.list.deleteTitle'),
    message: t('practice.stories.list.deleteMessage', { title: props.story.title }),
    icon: 'pi pi-exclamation-triangle',
    rejectProps: {
      label: t('practice.common.actions.cancel'),
      severity: 'secondary',
      outlined: true,
    },
    acceptProps: { label: t('practice.common.actions.delete'), severity: 'danger' },
    accept: () => {
      void perform('delete', async () => {
        await PracticePlanApi.deleteStory(props.story.id);
        emit('removed', props.story.id);
      });
    },
  });
};
</script>

<template>
  <li class="story-item">
    <div class="story-item__head">
      <h3 :id="titleId" class="story-item__title" lang="en">{{ story.title }}</h3>
      <p class="story-item__meta">{{ meta }}</p>
    </div>
    <ul class="story-item__words">
      <li v-for="word in story.words" :key="word" class="story-item__word" lang="en">
        {{ word }}
      </li>
    </ul>
    <p v-if="story.materialId === undefined" class="story-item__note">
      {{ t('practice.stories.list.materialMissing') }}
    </p>
    <div class="story-item__actions">
      <Button
        text
        size="small"
        :icon="open ? 'pi pi-eye-slash' : 'pi pi-eye'"
        :label="toggleLabel"
        :aria-expanded="open"
        :aria-describedby="titleId"
        @click="open = !open"
      />
      <StoryListenActions v-if="story.materialId !== undefined" :material-id="story.materialId" />
      <Button
        v-else
        size="small"
        icon="pi pi-refresh"
        :label="t('practice.stories.list.rebuild')"
        :loading="busy === 'rebuild'"
        :disabled="busy !== undefined"
        :aria-describedby="titleId"
        @click="rebuild"
      />
      <Button
        text
        size="small"
        severity="danger"
        icon="pi pi-trash"
        :label="t('practice.common.actions.delete')"
        :loading="busy === 'delete'"
        :disabled="busy !== undefined"
        :aria-describedby="titleId"
        @click="remove"
      />
    </div>
    <StoriesFailure v-if="failure" :title="failureTitle" :error="failure.error" />
    <StoryTextPreview v-if="open" :sentences="story.sentences" :words="story.words" />
  </li>
</template>

<style scoped>
.story-item {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem 0;
  border-top: 1px solid var(--ui-border);
}

.story-item:first-child {
  padding-top: 0.25rem;
  border-top: 0;
}

.story-item__head {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.story-item__title {
  margin: 0;
  overflow-wrap: anywhere;
  color: rgb(var(--ui-ink));
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
}

.story-item__meta,
.story-item__note {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.story-item__words {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.story-item__word {
  max-width: 100%;
  padding: 0.1rem 0.5rem;
  overflow-wrap: anywhere;
  border-radius: 0.4rem;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: rgb(var(--ui-ink));
  font-size: 0.78rem;
}

.story-item__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.5rem;
}
</style>
