import { computed, inject, provide, type ComputedRef, type InjectionKey } from 'vue';
import { useRoute } from 'vue-router';
import { PRACTICE_VIEWS, type PracticeView } from 'src/constants/practice';

/** What the practice page shows: the hub, one of the `/practice/:view` views, or a book. */
export type PracticePageView = PracticeView | 'hub' | 'book';

/**
 * Shared context of `/practice`, provided once by the dispatcher (`PracticePage.vue`). It only
 * says which view the route selects; everything else is state of the view itself.
 */
export interface PracticePageContext {
  view: ComputedRef<PracticePageView>;
  /** Id of `/practice/books/:bookId`; `undefined` on every other route. */
  bookId: ComputedRef<number | undefined>;
}

const PRACTICE_PAGE_KEY: InjectionKey<PracticePageContext> = Symbol('practice-page');

export function providePracticePage(): PracticePageContext {
  const ctx = createPracticePageContext();
  provide(PRACTICE_PAGE_KEY, ctx);
  return ctx;
}

export function injectPracticePage(): PracticePageContext {
  const ctx = inject(PRACTICE_PAGE_KEY);
  if (!ctx) {
    throw new Error('injectPracticePage() called outside the PracticePage dispatcher.');
  }
  return ctx;
}

function createPracticePageContext(): PracticePageContext {
  const route = useRoute();

  const bookId = computed(() => {
    const raw = route.params.bookId;
    return typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : undefined;
  });

  const view = computed<PracticePageView>(() => {
    if (bookId.value !== undefined) return 'book';
    const raw = route.params.view;
    return PRACTICE_VIEWS.find((candidate) => candidate === raw) ?? 'hub';
  });

  return { view, bookId };
}
