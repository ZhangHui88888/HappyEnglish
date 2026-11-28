import { computed, type ComputedRef } from 'vue';
import { injectPracticePage } from 'src/composables/practice-page/usePracticePage';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';

/** Heading of the practice page: the name of the current section (a book belongs to "word books"). */
export function usePracticePageTitle(): ComputedRef<string> {
  const ctx = injectPracticePage();
  const { sectionLabel } = usePracticeLabels();
  return computed(() => sectionLabel(ctx.view.value === 'book' ? 'books' : ctx.view.value));
}
