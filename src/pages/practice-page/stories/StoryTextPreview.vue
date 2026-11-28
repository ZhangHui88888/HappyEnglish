<script setup lang="ts">
/** The sentences of a story with its target words marked, and the Chinese translation on demand. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { StorySentence } from 'src/models/practice-plan';
import { highlightSegments } from './story-highlight';

const props = defineProps<{
  sentences: readonly StorySentence[];
  words: readonly string[];
}>();

const { t } = useI18n();
const showChinese = ref(false);

const lines = computed(() =>
  props.sentences.map((sentence) => ({
    segments: highlightSegments(sentence.en, props.words),
    zh: sentence.zh,
  })),
);
const toggleLabel = computed(() =>
  showChinese.value
    ? t('practice.stories.text.hideChinese')
    : t('practice.stories.text.showChinese'),
);
</script>

<template>
  <div class="story-text">
    <Button
      class="story-text__toggle"
      icon="pi pi-language"
      text
      size="small"
      :label="toggleLabel"
      :aria-pressed="showChinese"
      @click="showChinese = !showChinese"
    />
    <ol class="story-text__lines">
      <li v-for="(line, index) in lines" :key="index" class="story-text__line">
        <p class="story-text__en" lang="en">
          <template v-for="(segment, part) in line.segments" :key="part">
            <mark v-if="segment.mark" class="story-text__mark">{{ segment.text }}</mark>
            <template v-else>{{ segment.text }}</template>
          </template>
        </p>
        <p v-if="showChinese && line.zh" class="story-text__zh" lang="zh-CN">{{ line.zh }}</p>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.story-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.4rem;
}

.story-text__lines {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.story-text__en {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1rem;
  line-height: 1.7;
}

.story-text__mark {
  padding: 0 0.15em;
  border-radius: 0.25rem;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: inherit;
  font-weight: 600;
}

.story-text__zh {
  margin: 0.1rem 0 0;
  color: var(--ui-muted);
  font-size: 0.875rem;
  line-height: 1.6;
}
</style>
