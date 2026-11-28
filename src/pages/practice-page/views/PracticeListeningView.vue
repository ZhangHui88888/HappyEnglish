<script setup lang="ts">
/**
 * Intensive listening (`/practice/listening`): the listening materials with their progress, and
 * the two ways to add one (a translated novel chapter or pasted English text). Arriving with
 * `?book=&chapter=` (the reader toolbar button) imports that chapter right away.
 */
import { computed, nextTick, ref, type ComponentPublicInstance } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import type {
  ChapterCandidate,
  ListeningMaterialDetail,
  ListeningMaterialSummary,
} from 'src/models/practice-listening';
import { practiceErrorKey } from 'src/services/practice-error';
import ListeningChapterDialog from '../listening/ListeningChapterDialog.vue';
import ListeningCustomTextDialog from '../listening/ListeningCustomTextDialog.vue';
import ListeningEmptyState from '../listening/ListeningEmptyState.vue';
import ListeningImportNotice from '../listening/ListeningImportNotice.vue';
import ListeningInlineMessage from '../listening/ListeningInlineMessage.vue';
import ListeningMaterialCard from '../listening/ListeningMaterialCard.vue';
import ListeningRenameDialog from '../listening/ListeningRenameDialog.vue';
import { useChapterImport } from '../listening/useChapterImport';
import { useArrivalImport, useMaterialLibrary } from '../listening/useMaterialLibrary';

const { t } = useI18n();
const {
  materials,
  initialLoading,
  error,
  reload,
  actionError,
  clearActionError,
  askDelete,
  chapterMaterial,
} = useMaterialLibrary();
const {
  state: importState,
  start: startImport,
  showCreated,
  refresh: refreshImport,
  retry: retryImport,
  dismiss: dismissImport,
} = useChapterImport(reload);
useArrivalImport(startImport);

const chapterDialogOpen = ref(false);
const customDialogOpen = ref(false);
const renameTarget = ref<ListeningMaterialSummary | null>(null);
/** Where the focus goes when a message it was in goes away. */
const chapterButton = ref<ComponentPublicInstance | null>(null);

/** After declining to import a changed chapter again, its existing material stays available. */
const declinedMaterial = computed(() =>
  importState.value.phase === 'declined'
    ? chapterMaterial(importState.value.target.chapterId)
    : undefined,
);

function focusPageActions(): void {
  void nextTick(() => (chapterButton.value?.$el as HTMLElement | undefined)?.focus());
}

const dismissNotice = (): void => {
  dismissImport();
  focusPageActions();
};

const dismissActionError = (): void => {
  clearActionError();
  focusPageActions();
};

const openChapterDialog = (): void => {
  chapterDialogOpen.value = true;
};

const openCustomDialog = (): void => {
  customDialogOpen.value = true;
};

const importCandidate = (chapter: ChapterCandidate): void => {
  chapterDialogOpen.value = false;
  void startImport({
    bookId: chapter.bookId,
    chapterId: chapter.chapterId,
    title: chapter.chapterTitle,
  });
};

const materialCreated = (material: ListeningMaterialDetail): void => {
  customDialogOpen.value = false;
  showCreated(material);
  reload();
};

const materialRenamed = (material: ListeningMaterialSummary): void => {
  renameTarget.value = null;
  refreshImport(material);
  reload();
};

/** A deleted material must not stay reachable through the notice's buttons. */
const deleteMaterial = (material: ListeningMaterialSummary): void => {
  askDelete(material, () => {
    const notice = importState.value;
    if (notice.phase === 'done' && notice.material.id === material.id) dismissImport();
  });
};
</script>

<template>
  <section class="practice-listening-view">
    <PracticeSectionHeader
      :title="t('practice.listening.library.title')"
      :subtitle="t('practice.listening.library.subtitle')"
    >
      <template #actions>
        <Button
          ref="chapterButton"
          size="small"
          icon="pi pi-book"
          :label="t('practice.listening.actions.fromChapter')"
          @click="openChapterDialog"
        />
        <Button
          size="small"
          icon="pi pi-file-edit"
          severity="secondary"
          outlined
          :label="t('practice.listening.actions.customText')"
          @click="openCustomDialog"
        />
      </template>
    </PracticeSectionHeader>

    <ListeningImportNotice
      :state="importState"
      :fallback-material="declinedMaterial"
      @retry="retryImport"
      @dismiss="dismissNotice"
    />
    <ListeningInlineMessage
      v-if="actionError !== undefined"
      tone="danger"
      :text="t(practiceErrorKey(actionError))"
      @dismiss="dismissActionError"
    />

    <PracticeAsyncState :loading="initialLoading" :error="error" @retry="reload">
      <ListeningEmptyState
        v-if="materials.length === 0"
        @chapter="openChapterDialog"
        @custom="openCustomDialog"
      />
      <ul v-else class="practice-listening-view__grid">
        <li v-for="material in materials" :key="material.id">
          <ListeningMaterialCard
            :material="material"
            @rename="renameTarget = material"
            @delete="deleteMaterial(material)"
          />
        </li>
      </ul>
    </PracticeAsyncState>

    <ListeningChapterDialog v-model:visible="chapterDialogOpen" @import="importCandidate" />
    <ListeningCustomTextDialog v-model:visible="customDialogOpen" @created="materialCreated" />
    <ListeningRenameDialog
      :material="renameTarget"
      @close="renameTarget = null"
      @renamed="materialRenamed"
    />
  </section>
</template>

<style scoped>
.practice-listening-view {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.practice-listening-view__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr));
  gap: 0.85rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
