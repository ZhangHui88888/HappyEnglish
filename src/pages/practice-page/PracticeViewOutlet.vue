<script setup lang="ts">
/**
 * Renders the practice view the route selects. Views are loaded on demand so one view that is
 * still being built (or broken) never takes the whole practice page down with it.
 */
import { computed, defineAsyncComponent, type Component } from 'vue';
import {
  injectPracticePage,
  type PracticePageView,
} from 'src/composables/practice-page/usePracticePage';

const VIEW_COMPONENTS: Record<PracticePageView, Component> = {
  hub: defineAsyncComponent(() => import('./views/PracticeHubView.vue')),
  book: defineAsyncComponent(() => import('./views/PracticeBookDetailView.vue')),
  books: defineAsyncComponent(() => import('./views/PracticeBooksView.vue')),
  mistakes: defineAsyncComponent(() => import('./views/PracticeMistakesView.vue')),
  favorites: defineAsyncComponent(() => import('./views/PracticeFavoritesView.vue')),
  mastery: defineAsyncComponent(() => import('./views/PracticeMasteryView.vue')),
  listening: defineAsyncComponent(() => import('./views/PracticeListeningView.vue')),
  typing: defineAsyncComponent(() => import('./views/PracticeTypingView.vue')),
  drills: defineAsyncComponent(() => import('./views/PracticeDrillsView.vue')),
  stats: defineAsyncComponent(() => import('./views/PracticeStatsView.vue')),
  plan: defineAsyncComponent(() => import('./views/PracticePlanView.vue')),
  'vocab-test': defineAsyncComponent(() => import('./views/PracticeVocabTestView.vue')),
  stories: defineAsyncComponent(() => import('./views/PracticeStoriesView.vue')),
};

const ctx = injectPracticePage();

const viewComponent = computed(() => VIEW_COMPONENTS[ctx.view.value]);
/** A different book is a different page: its view starts from scratch. */
const viewKey = computed(() => `${ctx.view.value}:${ctx.bookId.value ?? ''}`);
</script>

<template>
  <component :is="viewComponent" :key="viewKey" />
</template>
