<script setup lang="ts">
/**
 * Choose what to type (mistake words, a chapter, custom words or a listening material) and
 * how (normal or the word-rain game), then open the typing session.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeChapterPicker from 'src/components/practice/PracticeChapterPicker.vue';
import PracticeMaterialPicker from 'src/components/practice/PracticeMaterialPicker.vue';
import {
  usePracticeNavigation,
  type TypingTarget,
} from 'src/composables/practice/shared/usePracticeNavigation';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { WordChapterRef } from 'src/models/practice';
import {
  customTypingEntries,
  readCustomTypingText,
  writeCustomTypingText,
} from 'src/services/practice/typing/custom-words';
import {
  TYPING_MODES,
  TYPING_SOURCES,
  type TypingMode,
  type TypingSource,
} from 'src/services/practice/typing/typing-target';
import TypingChoiceCards from './TypingChoiceCards.vue';
import TypingCustomWords from './TypingCustomWords.vue';

const SOURCE_ICONS: Record<TypingSource, string> = {
  errors: 'pi-times-circle',
  chapter: 'pi-book',
  custom: 'pi-pencil',
  material: 'pi-headphones',
};
const MODE_ICONS: Record<TypingMode, string> = { normal: 'pi-align-left', game: 'pi-bolt' };

const { t } = useI18n();
const { openTyping } = usePracticeNavigation();

const source = ref<TypingSource>('errors');
const mode = ref<TypingMode>('normal');
const bookId = ref<number>();
const chapters = ref<WordChapterRef[]>([]);
const materialId = ref<number>();
const customText = ref(readCustomTypingText());

watch(customText, (text) => writeCustomTypingText(text), { flush: 'sync' });

const sourceOptions = computed(() =>
  TYPING_SOURCES.map((value) => ({
    value,
    icon: SOURCE_ICONS[value],
    label: t(`practice.typing.sources.${value}`),
    hint: t(`practice.typing.sourceHints.${value}`, { count: PRACTICE_LIMITS.errorSample }),
  })),
);
const modeOptions = computed(() =>
  TYPING_MODES.map((value) => ({
    value,
    icon: MODE_ICONS[value],
    label: t(`practice.typing.modes.${value}`),
    hint: t(`practice.typing.modeHints.${value}`),
  })),
);

/** The ids of the chosen source, or `undefined` while something is still missing. */
const sourceIds = computed((): Partial<TypingTarget> | undefined => {
  const chapterId = chapters.value[0]?.id;
  if (source.value === 'chapter') {
    return bookId.value && chapterId ? { bookId: bookId.value, chapterId } : undefined;
  }
  if (source.value === 'material')
    return materialId.value ? { materialId: materialId.value } : undefined;
  if (source.value === 'custom')
    return customTypingEntries(customText.value).length > 0 ? {} : undefined;
  return {};
});

function start(): void {
  const ids = sourceIds.value;
  if (ids) openTyping({ ...ids, source: source.value, mode: mode.value });
}
</script>

<template>
  <section class="typing-start">
    <TypingChoiceCards
      v-model="source"
      :label="t('practice.typing.view.sourceTitle')"
      :options="sourceOptions"
    />
    <div v-if="source !== 'errors'" class="typing-start__details">
      <PracticeChapterPicker
        v-if="source === 'chapter'"
        v-model:book-id="bookId"
        v-model:chapters="chapters"
      />
      <PracticeMaterialPicker v-else-if="source === 'material'" v-model:material-id="materialId" />
      <TypingCustomWords v-else v-model="customText" />
    </div>
    <TypingChoiceCards
      v-model="mode"
      :label="t('practice.typing.view.modeTitle')"
      :options="modeOptions"
    />
    <div class="typing-start__actions">
      <Button
        icon="pi pi-play"
        :label="t('practice.common.actions.start')"
        :disabled="!sourceIds"
        @click="start"
      />
    </div>
  </section>
</template>

<style scoped>
.typing-start {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  padding: 1.1rem 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
}

.typing-start__details {
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background: var(--white-opacity-3);
}

.typing-start__actions {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 600px) {
  .typing-start {
    padding: 0.9rem;
  }

  .typing-start__actions :deep(.p-button) {
    width: 100%;
  }
}
</style>
