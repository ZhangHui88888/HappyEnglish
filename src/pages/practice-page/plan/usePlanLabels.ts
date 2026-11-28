import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlanTask, PlanTaskResource } from 'src/models/practice-plan';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { PracticeApi } from 'src/services/practice-api';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import { positionRuns } from 'src/services/practice/plan/plan-format';

const SEPARATOR = ' · ';

/**
 * One line about a task: its type and what it links to, e.g. "Vocabulary · IELTS vocabulary ·
 * Chapters 3–5". The book and material lists load in the background; until they are there (or
 * when they fail) the names are left out, since the tasks themselves are the content of the view.
 */
export function usePlanLabels(): { describe: (task: PlanTask) => string } {
  const { t } = useI18n();
  const { bookTitle, chapterTitle } = usePracticeLabels();
  const books = useAsyncResource(() => PracticeApi.listBooks());
  const materials = useAsyncResource(() => PracticeListeningApi.listMaterials());

  const bookNames = computed(() => {
    const list = books.data.value?.books;
    return list && new Map(list.map((book) => [book.id, bookTitle(book)]));
  });
  const materialNames = computed(() => {
    const list = materials.data.value?.materials;
    return list && new Map(list.map((material) => [material.id, material.title]));
  });

  const nameIn = (names: Map<number, string> | undefined, id: number, missing: string): string =>
    names ? (names.get(id) ?? t(missing)) : '';

  const chapterText = (positions: readonly number[]): string => {
    const [only] = positions;
    if (only === undefined) return '';
    return positions.length === 1
      ? chapterTitle({ position: only })
      : t('practice.plan.task.chapters', { list: positionRuns(positions) });
  };

  const vocabularyParts = ({ bookId, chapterPositions = [] }: PlanTaskResource): string[] => {
    if (bookId === undefined) return [];
    const book = nameIn(bookNames.value, bookId, 'practice.plan.task.missingBook');
    return [book, chapterText(chapterPositions)];
  };

  const resourceParts = (task: PlanTask): string[] => {
    const { materialId } = task.resource;
    if (task.taskType === 'vocabulary') return vocabularyParts(task.resource);
    if (task.taskType !== 'listening' || materialId === undefined) return [];
    return [nameIn(materialNames.value, materialId, 'practice.plan.task.missingMaterial')];
  };

  const describe = (task: PlanTask): string =>
    [t(`practice.plan.types.${task.taskType}`), ...resourceParts(task)]
      .filter((part) => part !== '')
      .join(SEPARATOR);

  return { describe };
}
