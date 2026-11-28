import { ref, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfirm } from 'primevue/useconfirm';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import { ApiError } from 'src/services/api-client';
import { PracticeListeningApi } from 'src/services/practice-listening-api';

export interface ChapterImportTarget {
  bookId: string;
  chapterId: string;
  /** Known when the chapter was picked from the chapter list; the reader button does not know it. */
  title?: string;
}

export type ImportOutcome = 'created' | 'reused' | 'replaced';

/** What the notice above the material list shows about the newest import. */
export type ImportNoticeState =
  | { phase: 'idle' }
  | { phase: 'importing' | 'confirming' | 'declined'; target: ChapterImportTarget }
  | { phase: 'failed'; target: ChapterImportTarget; error: unknown }
  | { phase: 'done'; outcome: ImportOutcome; material: ListeningMaterialSummary };

export interface ChapterImport {
  state: Ref<ImportNoticeState>;
  /** Resolves once the import settled: done, failed, or the replace question answered. */
  start: (target: ChapterImportTarget) => Promise<void>;
  /** Shows the "ready" notice for a material created another way (pasted text). */
  showCreated: (material: ListeningMaterialSummary) => void;
  /** The notice's material was renamed: the notice shows the new title. */
  refresh: (material: ListeningMaterialSummary) => void;
  retry: () => void;
  dismiss: () => void;
}

/**
 * Imports a novel chapter as a listening material (SPEC 6.12). A chapter whose text changed after
 * an import with progress answers 409 `material_changed`; the user then confirms in the page's
 * confirm dialog whether to import it again with `replace: true`, which resets the progress.
 */
export function useChapterImport(onImported: () => void): ChapterImport {
  const { t } = useI18n();
  const confirm = useConfirm();
  const state = ref<ImportNoticeState>({ phase: 'idle' });
  // Only the newest import (or dismissal) may change the notice.
  let latest = 0;

  async function run(target: ChapterImportTarget, replace: boolean): Promise<void> {
    const call = ++latest;
    state.value = { phase: 'importing', target };
    try {
      const result = await PracticeListeningApi.importChapter({
        bookId: target.bookId,
        chapterId: target.chapterId,
        ...(replace ? { replace } : {}),
      });
      if (call !== latest) return;
      state.value = { phase: 'done', outcome: result.status, material: result.material };
      onImported();
    } catch (error) {
      if (call !== latest) return;
      if (error instanceof ApiError && error.code === 'material_changed') {
        await askToReplace(target, call);
      } else {
        state.value = { phase: 'failed', target, error };
      }
    }
  }

  /** Resolves once the question is answered (and a replacing import is over). */
  function askToReplace(target: ChapterImportTarget, call: number): Promise<void> {
    state.value = { phase: 'confirming', target };
    let answered = false;
    let settle: (done?: Promise<void>) => void = () => undefined;
    const settled = new Promise<void>((resolve) => {
      settle = resolve;
    });
    const answer = (replace: boolean): void => {
      if (answered) return;
      answered = true;
      if (call !== latest) settle();
      else if (replace) settle(run(target, true));
      else {
        state.value = { phase: 'declined', target };
        settle();
      }
    };
    confirm.require({
      group: 'practice',
      defaultFocus: 'reject',
      header: t('practice.listening.import.changedHeader'),
      message: t('practice.listening.import.changedMessage'),
      icon: 'pi pi-exclamation-triangle',
      rejectProps: {
        label: t('practice.common.actions.cancel'),
        severity: 'secondary',
        outlined: true,
      },
      acceptProps: { label: t('practice.listening.import.replace'), severity: 'danger' },
      accept: () => answer(true),
      reject: () => answer(false),
      // Closing the dialog (Escape, the close button) keeps the old material as well.
      onHide: () => answer(false),
    });
    return settled;
  }

  const start = (target: ChapterImportTarget): Promise<void> => run(target, false);

  const showCreated = (material: ListeningMaterialSummary): void => {
    latest += 1;
    state.value = { phase: 'done', outcome: 'created', material };
  };

  const refresh = (material: ListeningMaterialSummary): void => {
    const current = state.value;
    if (current.phase === 'done' && current.material.id === material.id) {
      state.value = { ...current, material };
    }
  };

  const retry = (): void => {
    const current = state.value;
    if (current.phase === 'failed') void run(current.target, false);
  };

  const dismiss = (): void => {
    latest += 1;
    state.value = { phase: 'idle' };
  };

  return { state, start, showCreated, refresh, retry, dismiss };
}
