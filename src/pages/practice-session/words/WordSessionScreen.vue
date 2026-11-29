<script setup lang="ts">
/**
 * A running word session inside the session shell (SPEC 6.9): the toolbar, the current step
 * (or the summary once it is done), the action bar, the word-list drawer and the practice
 * settings dialog. The overlays hold the session's automatic moves while they are open and
 * give the focus back to the answer input when they close.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { provideSessionHold } from 'src/composables/practice/sessions/useSessionHold';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import {
  buildSummary,
  currentWord,
  previousEntry,
  progressCounts,
  wordStatuses,
  type WordStatusEntry,
} from 'src/services/practice/sessions/word-session-progress';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import PracticeSettingsDialog from '../shared/settings/PracticeSettingsDialog.vue';
import WordActionBar, { type WordBarAction } from './WordActionBar.vue';
import WordListDrawer from './WordListDrawer.vue';
import WordSessionSummary from './WordSessionSummary.vue';
import WordSessionToolbar from './WordSessionToolbar.vue';
import WordStepArea from './WordStepArea.vue';
import type { WordSessionController } from './word-session-controller';
import { nextChapterRequest, unavailableModes } from './word-session-requests';
import { useFocusReturn } from './useFocusReturn';
import { useWordSessionActions } from './useWordSessionActions';
import { useWordSessionSwitch } from './useWordSessionSwitch';

const props = defineProps<{ controller: WordSessionController; immersive: boolean }>();
const emit = defineEmits<{ exit: []; 'update:immersive': [value: boolean] }>();

const { t } = useI18n();
const { sessionTitle } = usePracticeLabels();
const navigation = usePracticeNavigation();
const store = usePracticePreferencesStore();
const { core, learner, commands } = props.controller;
const { state } = core;

const listOpen = ref(false);
const previousOpen = ref(false);
const settingsOpen = ref(false);
/** The settings dialog is mounted on first use only. */
const settingsUsed = ref(false);

const engine = computed(() => core.engine.value);
const finish = computed(() => core.finish.value);
const shortcutsEnabled = computed(
  () => finish.value === 'running' && !listOpen.value && !settingsOpen.value,
);
const actions = useWordSessionActions(
  props.controller,
  { list: listOpen, previous: previousOpen },
  shortcutsEnabled,
);
const switcher = useWordSessionSwitch(props.controller);
provideSessionHold(props.controller.pacing.holdWhile);
// Nothing moves on by itself while the previous word is looked at.
props.controller.pacing.holdWhile(previousOpen);
useFocusReturn(actions.answerInput, [listOpen, settingsOpen]);

const counts = computed(() => progressCounts(engine.value));
const progress = computed(() => counts.value.completedItems / Math.max(counts.value.totalItems, 1));
const progressLabel = computed(() => `${counts.value.completedItems}/${counts.value.totalItems}`);
const chapterTarget = computed(() => {
  const { book, chapter, kind } = state.session;
  return kind === 'chapter' && book && chapter
    ? { bookId: book.id, chapterId: chapter.id }
    : undefined;
});
const unavailable = unavailableModes(state);

const word = computed(() => currentWord(engine.value));
const entries = computed(() => wordStatuses(engine.value));
const keysWhere = (test: (entry: WordStatusEntry) => boolean): string[] =>
  entries.value.filter(test).map((entry) => entry.word.wordKey);
const favoriteKeys = computed(() => keysWhere((entry) => learner.isFavorite(entry.word)));
const knownKeys = computed(() => keysWhere((entry) => learner.isKnown(entry.word.wordKey)));
const bar = computed(() => ({
  answering: engine.value.current?.phase === 'answering',
  hasPrevious: previousEntry(engine.value) !== undefined,
  favorite: word.value ? learner.isFavorite(word.value) : false,
}));

const summary = computed(() => buildSummary(engine.value));
const notice = computed(() => {
  const current = learner.notice.value;
  return current?.kind === 'error' ? t(current.messageKey) : '';
});
/** Answers still waiting for a retry, or answers the server refused, on the summary. */
const saveNotice = computed(() => {
  const unsent = core.reporter.unsent.value;
  if (unsent > 0) return t('practice.session.notices.unsaved', { count: unsent });
  return core.reporter.failed.value ? t('practice.session.notices.reportFailed') : '';
});
const backLabel = computed(() =>
  t(chapterTarget.value ? 'practice.session.summary.backToBook' : 'practice.common.actions.back'),
);

const BAR_ACTIONS: Record<WordBarAction, () => void> = {
  previous: () => actions.togglePanel('previous'),
  skip: commands.skipOrNext,
  known: actions.markCurrentKnown,
  favorite: actions.toggleCurrentFavorite,
  example: () => actions.toggleDisplay('showExample'),
  phonetic: () => actions.toggleDisplay('showPhonetic'),
};

function onBarAction(action: WordBarAction): void {
  core.timer.markActive();
  BAR_ACTIONS[action]();
}

function openSettings(): void {
  settingsUsed.value = true;
  settingsOpen.value = true;
}

function back(): void {
  const target = chapterTarget.value;
  if (target) navigation.openBook(target.bookId);
  else emit('exit');
}

// The previous word belongs to the step it was opened on.
watch(core.stepSerial, () => {
  previousOpen.value = false;
});
</script>

<template>
  <PracticeSessionShell
    :title="sessionTitle(state.session)"
    :progress="progress"
    :progress-label="progressLabel"
    :immersive="immersive"
    @update:immersive="emit('update:immersive', $event)"
    @exit="emit('exit')"
  >
    <template #actions>
      <WordSessionToolbar
        :mode="engine.mode"
        :unavailable-modes="unavailable"
        :chapter="chapterTarget"
        :busy="switcher.busy.value"
        :list-open="listOpen"
        :immersive="immersive"
        @mode="switcher.switchMode"
        @chapter="switcher.switchChapter"
        @list="actions.togglePanel('list')"
        @settings="openSettings"
        @immersive="emit('update:immersive', $event)"
      />
    </template>
    <WordSessionSummary
      v-if="finish === 'done'"
      :summary="summary"
      :elapsed-ms="core.elapsedMs.value"
      :skipped-mastered="state.skippedMastered"
      :skipped-without-definition="state.skippedWithoutDefinition"
      :has-next-chapter="nextChapterRequest(state, engine.mode) !== undefined"
      :back-label="backLabel"
      :busy="switcher.busy.value"
      :message="notice"
      :save-notice="saveNotice"
      @again="switcher.practiseAgain"
      @next-chapter="switcher.nextChapter"
      @back="back"
    />
    <PracticeAsyncState v-else-if="finish === 'saving'" :loading="true" />
    <WordStepArea
      v-else
      :controller="controller"
      :previous-open="previousOpen"
      @close-previous="previousOpen = false"
      @mode="switcher.switchMode"
    />
    <template v-if="finish === 'running'" #footer>
      <WordActionBar
        :answering="bar.answering"
        :has-previous="bar.hasPrevious"
        :previous-open="previousOpen"
        :favorite="bar.favorite"
        :show-example="store.preferences.display.showExample"
        :show-phonetic="store.preferences.display.showPhonetic"
        @action="onBarAction"
      />
    </template>
  </PracticeSessionShell>
  <WordListDrawer
    v-model:visible="listOpen"
    :entries="entries"
    :mask-pending="engine.mode !== 'read_choice'"
    :favorite-keys="favoriteKeys"
    :known-keys="knownKeys"
    @favorite="learner.toggleFavorite"
    @known="learner.toggleKnown"
  />
  <PracticeSettingsDialog v-if="settingsUsed" v-model:visible="settingsOpen" />
</template>
