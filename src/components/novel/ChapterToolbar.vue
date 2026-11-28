<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { ref, computed } from 'vue';
import Button from 'primevue/button';
import SplitButton from 'primevue/splitbutton';
import type { Chapter, Novel, Paragraph } from 'src/models/novel';
import type { EditMode } from 'src/composables/book-details/useEditMode';
import { getChapterBilingualDisplayTitle } from 'src/utils';
import { useUiStore } from 'src/stores/ui';
import ToolbarBadgeButton from 'src/components/novel/ToolbarBadgeButton.vue';
import ReaderFullscreenButton from 'src/components/novel/ReaderFullscreenButton.vue';
import { useReaderListeningLink } from 'src/composables/practice/listening/useReaderListeningLink';
import ReadingModeControl from './ReadingModeControl.vue';

interface EditModeOption {
  value: EditMode;
  icon: string;
  title: string;
}

interface TranslationStatus {
  hasNone: boolean;
  hasAll: boolean;
}

import type { MenuItem } from 'primevue/menuitem';

const props = defineProps<{
  selectedChapter: Chapter | null;
  book: Novel | null;
  canUndo: boolean;
  canRedo: boolean;
  undoDescription: string | null;
  redoDescription: string | null;
  editMode: EditMode;
  editModeOptions: EditModeOption[];
  isTranslationClickLocked: boolean;
  selectedChapterParagraphs: Paragraph[];
  usedTermCount: number;
  usedCharacterCount: number;
  usedMemoryCount: number;
  translationStatus: TranslationStatus;
  translationButtonLabel: string;
  translationButtonMenuItems: MenuItem[];
  isTranslatingChapter: boolean;
  isPolishingChapter: boolean;
  isSearchVisible: boolean;
  isSmallScreen: boolean;
}>();

const emit = defineEmits<{
  (e: 'undo'): void;
  (e: 'redo'): void;
  (e: 'update:editMode', value: EditMode): void;
  (e: 'toggleTranslationClickLock'): void;
  (e: 'toggleExport', event: Event): void;
  (e: 'toggleTermPopover', event: Event): void;
  (e: 'toggleCharacterPopover', event: Event): void;
  (e: 'toggleMemoryPopover', event: Event): void;
  (e: 'translationButtonClick'): void;
  (e: 'toggleSearch'): void;
  (e: 'toggleKeyboardShortcuts', event: Event): void;
  (e: 'toggleSpecialInstructions', event: Event): void;
}>();

const modeTitleKeys: Record<EditMode, string> = {
  original: 'workbench.editOriginal',
  translation: 'workbench.translateEdit',
  preview: 'workbench.preview',
};
const actionKeys: Record<string, string> = {
  翻译本章: 'workbench.translateChapter',
  继续翻译: 'workbench.continueTranslation',
  润色本章: 'workbench.polishChapter',
  重新翻译: 'workbench.retranslate',
  校对本章: 'workbench.proofreadChapter',
};
const translatedActionLabel = (label: string) =>
  actionKeys[label] ? t(actionKeys[label]!) : label;
const localizedTranslationMenu = computed(() =>
  props.translationButtonMenuItems.map((item) => ({
    ...item,
    label: typeof item.label === 'string' ? translatedActionLabel(item.label) : item.label,
  })),
);
const uiStore = useUiStore();
const isToolbarExpanded = ref(false);
const { disabled: listeningDisabled, open: openListening } = useReaderListeningLink(
  () => props.book,
  () => props.selectedChapter,
);

const handleEditModeChange = (value: EditMode) => {
  emit('update:editMode', value);
};

const handleToggleTermPopover = (event: Event) => {
  emit('toggleTermPopover', event);
};

const handleToggleCharacterPopover = (event: Event) => {
  emit('toggleCharacterPopover', event);
};

const handleToggleMemoryPopover = (event: Event) => {
  emit('toggleMemoryPopover', event);
};

const handleToggleKeyboardShortcuts = (event: Event) => {
  emit('toggleKeyboardShortcuts', event);
};

// 把模板内的内联三元/&& 收敛为 computed，降低模板圈复杂度（复杂度转移到 script，不计入模板指标）
const translationSplitIcon = computed(() =>
  props.translationStatus.hasAll ? 'pi pi-sparkles' : 'pi pi-language',
);
const expandToggleIcon = computed(() =>
  isToolbarExpanded.value ? 'pi pi-chevron-up' : 'pi pi-chevron-down',
);
const expandToggleTitle = computed(() =>
  isToolbarExpanded.value ? t('workbench.collapseToolbar') : t('workbench.expandToolbar'),
);
const undoBtnTitle = computed(() =>
  props.undoDescription ? `${t('workbench.undo')}: ${props.undoDescription}` : t('workbench.undo'),
);
const redoBtnTitle = computed(() =>
  props.redoDescription ? `${t('workbench.redo')}: ${props.redoDescription}` : t('workbench.redo'),
);
const searchBtnIcon = computed(() =>
  props.isSearchVisible ? 'pi pi-search-minus' : 'pi pi-search',
);
const searchBtnTitle = computed(() =>
  props.isSearchVisible ? t('workbench.closeSearch') : t('workbench.search'),
);
const progressBtnActive = computed(
  () => uiStore.rightPanelOpen && uiStore.activeRightTab === 'progress',
);
const translationBtnLoading = computed(
  () => props.isTranslatingChapter || props.isPolishingChapter,
);
const translationBtnDisabled = computed(
  () =>
    props.isTranslatingChapter ||
    props.isPolishingChapter ||
    !props.selectedChapterParagraphs.length,
);
const editModeBtnClass = (value: EditMode) =>
  value === props.editMode ? '!bg-primary/20 !text-primary' : 'text-moon/70 hover:text-moon';
const translationClickLockIcon = computed(() =>
  props.isTranslationClickLocked ? 'pi pi-lock' : 'pi pi-lock-open',
);
const translationClickLockTitle = computed(() =>
  props.isTranslationClickLocked
    ? t('workbench.unlockTranslationClick')
    : t('workbench.lockTranslationClick'),
);
</script>

<template>
  <div class="chapter-toolbar">
    <!-- Primary row: title + translate button + expand toggle (always visible) -->
    <div class="chapter-toolbar-primary">
      <span
        v-if="selectedChapter"
        class="chapter-toolbar-title"
        :title="getChapterBilingualDisplayTitle(selectedChapter, book || undefined)"
      >
        {{ getChapterBilingualDisplayTitle(selectedChapter, book || undefined) }}
      </span>

      <div class="chapter-toolbar-primary-actions">
        <ReaderFullscreenButton v-if="!isSmallScreen" />
        <ReadingModeControl @select="handleEditModeChange('preview')" />

        <Button
          v-if="translationStatus.hasNone"
          :label="translatedActionLabel(translationButtonLabel)"
          icon="pi pi-language"
          size="small"
          class="translation-main-button !px-3"
          :loading="translationBtnLoading"
          :disabled="translationBtnDisabled"
          @click="emit('translationButtonClick')"
        />
        <SplitButton
          v-else
          :label="translatedActionLabel(translationButtonLabel)"
          :icon="translationSplitIcon"
          size="small"
          class="translation-main-button !px-3"
          :loading="translationBtnLoading"
          :disabled="translationBtnDisabled"
          :model="localizedTranslationMenu"
          @click="emit('translationButtonClick')"
        />

        <Button
          :icon="expandToggleIcon"
          rounded
          text
          size="small"
          class="toolbar-expand-toggle !w-8 !h-8 text-moon/70 hover:text-moon"
          :title="expandToggleTitle"
          @click="isToolbarExpanded = !isToolbarExpanded"
        />
      </div>
    </div>

    <!-- Secondary row: all other tools (collapsible on mobile) -->
    <div
      class="chapter-toolbar-secondary"
      :class="{ 'chapter-toolbar-secondary--expanded': isToolbarExpanded }"
    >
      <div class="chapter-toolbar-actions">
        <div class="toolbar-group toolbar-group-mode">
          <Button
            v-for="option in editModeOptions"
            :key="option.value"
            :icon="option.icon"
            :title="t(modeTitleKeys[option.value])"
            :aria-label="t(modeTitleKeys[option.value])"
            rounded
            text
            size="small"
            :class="['!w-8 !h-8', editModeBtnClass(option.value)]"
            @click="handleEditModeChange(option.value)"
          />
        </div>

        <Button
          :icon="translationClickLockIcon"
          rounded
          text
          size="small"
          class="!w-8 !h-8 text-moon/70 hover:text-moon"
          :class="{ '!bg-primary/20 !text-primary': isTranslationClickLocked }"
          :title="translationClickLockTitle"
          :aria-label="translationClickLockTitle"
          :aria-pressed="isTranslationClickLocked"
          @click="emit('toggleTranslationClickLock')"
        />

        <!-- 编辑组: 撤销/重做 -->
        <div class="toolbar-group">
          <Button
            icon="pi pi-undo"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :disabled="!canUndo"
            :title="undoBtnTitle"
            @click="emit('undo')"
          />
          <Button
            icon="pi pi-refresh"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :disabled="!canRedo"
            :title="redoBtnTitle"
            @click="emit('redo')"
          />
        </div>

        <div class="toolbar-divider"></div>

        <!-- 搜索 + 导出 -->
        <div class="toolbar-group">
          <Button
            :icon="searchBtnIcon"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :class="{ '!bg-primary/20 !text-primary': isSearchVisible }"
            :title="searchBtnTitle"
            @click="emit('toggleSearch')"
          />
          <Button
            icon="pi pi-file-export"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :title="t('workbench.export')"
            @click="(event: Event) => emit('toggleExport', event)"
          />
        </div>

        <div class="toolbar-divider"></div>

        <!-- 资源组: 术语/角色/记忆 -->
        <div class="toolbar-group">
          <ToolbarBadgeButton
            icon="pi pi-bookmark"
            :count="usedTermCount"
            :title="t('workbench.usedTerms', { count: usedTermCount })"
            @click="handleToggleTermPopover"
          />
          <ToolbarBadgeButton
            icon="pi pi-user"
            :count="usedCharacterCount"
            :title="t('workbench.usedCharacters', { count: usedCharacterCount })"
            @click="handleToggleCharacterPopover"
          />
          <ToolbarBadgeButton
            icon="pi pi-lightbulb"
            :count="usedMemoryCount"
            :title="t('workbench.usedMemories', { count: usedMemoryCount })"
            @click="handleToggleMemoryPopover"
          />
        </div>

        <div class="toolbar-divider"></div>

        <!-- 设置组: 快捷键/进度/设置 -->
        <div class="toolbar-group">
          <Button
            icon="pi pi-info-circle"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :title="t('workbench.shortcuts')"
            @click="handleToggleKeyboardShortcuts"
          />

          <Button
            icon="pi pi-objects-column"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :class="{ '!bg-primary/20 !text-primary': progressBtnActive }"
            :title="t('workbench.progress')"
            :disabled="isSmallScreen"
            @click="
              () => {
                uiStore.openRightPanel();
                uiStore.setActiveRightTab('progress');
              }
            "
          />

          <Button
            icon="pi pi-cog"
            rounded
            text
            size="small"
            class="!w-8 !h-8 text-moon/70 hover:text-moon"
            :title="t('workbench.translationSettings')"
            @click="(event: Event) => emit('toggleSpecialInstructions', event)"
          />
        </div>
        <div class="toolbar-divider" aria-hidden="true"></div>

        <!-- 精听：在这一组工具里（主行放不下时它会把右侧按钮挤出可视区） -->
        <div class="toolbar-group">
          <Button
            icon="pi pi-headphones"
            rounded
            text
            size="small"
            class="reader-listening-button !w-8 !h-8 text-moon/70 hover:text-moon"
            :title="t('practice.listening.reader.button')"
            :aria-label="t('practice.listening.reader.button')"
            :disabled="listeningDisabled"
            @click="openListening"
          />
        </div>
        <div v-if="$slots.audio" class="toolbar-divider" aria-hidden="true"></div>
        <div v-if="$slots.audio" class="toolbar-group"><slot name="audio" /></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chapter-toolbar {
  border-bottom: 1px solid var(--white-opacity-10);
  background: var(--white-opacity-5);
  backdrop-filter: blur(12px);
  padding: 0.5rem 1.5rem;
}

/* === Primary row: title + translate + toggle === */
.chapter-toolbar-primary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2rem;
}

.chapter-toolbar-title {
  display: inline-block;
  flex: 1;
  min-width: 0;
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1.35;
  color: var(--moon-opacity-90);
  opacity: 0.95;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chapter-toolbar-primary-actions {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex-shrink: 0;
  flex-wrap: wrap;
}

/* Expand toggle: hidden on desktop, visible on mobile/tablet */
.toolbar-expand-toggle {
  display: none;
}

/* === Secondary row: all tools === */
.chapter-toolbar-secondary {
  margin-top: 0.35rem;
}

.chapter-toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 0.125rem;
}

.toolbar-group {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
}

.toolbar-group-mode {
  background: var(--white-opacity-5);
  border-radius: 0.5rem;
  padding: 0.125rem;
}

.toolbar-divider {
  width: 1px;
  height: 1rem;
  background: var(--white-opacity-20);
  flex-shrink: 0;
}

/* === Tablet & Mobile: collapsible secondary toolbar === */
@media (max-width: 1279px) {
  .chapter-toolbar {
    padding: 0.5rem 0.75rem;
  }

  .chapter-toolbar-title {
    font-size: 0.8125rem;
    opacity: 0.9;
  }

  /* Show expand toggle on mobile/tablet */
  .toolbar-expand-toggle {
    display: inline-flex;
  }

  /* Hide translation button label text (icon-only) */
  .chapter-toolbar :deep(.translation-main-button .p-button-label) {
    display: none;
  }

  .chapter-toolbar :deep(.translation-main-button .p-button),
  .chapter-toolbar :deep(.translation-main-button .p-splitbutton-button) {
    padding-left: 0.6rem !important;
    padding-right: 0.6rem !important;
    min-width: 2.25rem;
  }

  /* Collapsible secondary section */
  .chapter-toolbar-secondary {
    max-height: 0;
    overflow: hidden;
    margin-top: 0;
    transition:
      max-height 0.25s ease-out,
      margin-top 0.25s ease-out;
  }

  .chapter-toolbar-secondary--expanded {
    max-height: 10rem;
    margin-top: 0.35rem;
    transition:
      max-height 0.3s ease-in,
      margin-top 0.2s ease-in;
  }

  /* Wrapped layout for secondary actions */
  .chapter-toolbar-actions {
    gap: 0.25rem;
    justify-content: flex-start;
    flex-wrap: wrap;
    overflow-x: visible;
    overflow-y: visible;
  }

  .toolbar-divider {
    display: none;
  }
}
</style>

<style scoped>
@media (max-width: 900px) {
  .chapter-toolbar-primary {
    flex-wrap: wrap;
  }
  .chapter-toolbar-title {
    flex-basis: 100%;
  }
  .chapter-toolbar-primary-actions {
    max-width: 100%;
  }
}
</style>
