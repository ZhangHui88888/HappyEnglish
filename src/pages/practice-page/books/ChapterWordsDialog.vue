<script setup lang="ts">
/** The words of one chapter with pronunciation and what the learner already knows about them. */
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import PracticeWordRow from 'src/components/practice/PracticeWordRow.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { LearnerWordState, PracticeWord, WordBookChapter } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { useReaderStore } from 'src/stores/reader';

const props = defineProps<{
  visible: boolean;
  bookId: number;
  chapter: WordBookChapter | null;
}>();

const emit = defineEmits<{ 'update:visible': [value: boolean] }>();

const { t } = useI18n();
const { chapterTitle } = usePracticeLabels();
const reader = useReaderStore();

const { data, loading, error, reload } = useAsyncResource(
  async () => {
    const chapter = props.chapter;
    if (!chapter) return [];
    return (await PracticeApi.getChapterWords(props.bookId, chapter.id)).words;
  },
  { immediate: false },
);

watch(
  () => [props.visible, props.chapter?.id] as const,
  ([visible]) => {
    if (visible) void reload();
  },
  { immediate: true },
);

const words = computed(() => data.value ?? []);
const header = computed(() =>
  props.chapter ? t('practice.books.words.title', { chapter: chapterTitle(props.chapter) }) : '',
);

function phoneticOf(word: PracticeWord): string {
  const preferUs = reader.wordPronunciation === 'en-US';
  return (
    (preferUs ? (word.phoneticUs ?? word.phoneticUk) : (word.phoneticUk ?? word.phoneticUs)) ?? ''
  );
}

function meaningOf(word: PracticeWord): string {
  const short = word.shortDefinition;
  if (short) return `${short.pos} ${short.text}`.trim();
  return word.definition.split('\n')[0] || t('practice.common.wordCard.noDefinition');
}

interface StateBadge {
  key: string;
  label: string;
}

function badgesOf(state: LearnerWordState): StateBadge[] {
  const badges: StateBadge[] = [];
  if (state.isMastered)
    badges.push({ key: 'mastered', label: t('practice.common.mastery.mastered') });
  else if (state.streak >= 2) {
    badges.push({ key: 'familiar', label: t('practice.common.mastery.familiar') });
  }
  if (state.inErrorBook) badges.push({ key: 'mistake', label: t('practice.books.words.mistake') });
  if (state.isFavorite) badges.push({ key: 'saved', label: t('practice.common.wordCard.saved') });
  if (state.inReview) badges.push({ key: 'review', label: t('practice.books.words.review') });
  return badges;
}
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="header"
    desktop-width="40rem"
    tablet-width="min(40rem, 94vw)"
    @update:visible="emit('update:visible', $event)"
  >
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="words.length === 0"
      :empty-text="t('practice.books.words.empty')"
      @retry="reload"
    >
      <p class="chapter-words__count">
        {{ t('practice.common.units.words', { count: words.length }) }}
      </p>
      <ul class="chapter-words">
        <li v-for="word in words" :key="word.wordKey" class="chapter-words__item">
          <PracticeWordRow
            :headword="word.headword"
            :phonetic="phoneticOf(word)"
            :meaning="meaningOf(word)"
          >
            <template #actions>
              <span
                v-for="badge in badgesOf(word.state)"
                :key="badge.key"
                class="chapter-words__badge"
                :class="`chapter-words__badge--${badge.key}`"
              >
                {{ badge.label }}
              </span>
              <PracticeSpeakButton :text="word.headword" />
            </template>
          </PracticeWordRow>
        </li>
      </ul>
    </PracticeAsyncState>
  </AdaptiveDialog>
</template>

<style scoped>
.chapter-words__count {
  margin: 0 0 0.5rem;
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.chapter-words {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.chapter-words__item + .chapter-words__item {
  border-top: 1px solid var(--ui-border);
}

.chapter-words__badge {
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  background: var(--white-opacity-8);
  color: var(--ui-muted);
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
}

.chapter-words__badge--mastered {
  background: var(--color-success-opacity-12);
  color: var(--color-success);
}

.chapter-words__badge--familiar,
.chapter-words__badge--saved {
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

.chapter-words__badge--mistake {
  background: var(--color-danger-opacity-15);
  color: var(--color-danger);
}
</style>
