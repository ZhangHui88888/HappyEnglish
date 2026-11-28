import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('src/layouts/MainLayout.vue'),
    children: [
      { path: '', component: () => import('src/pages/IndexPage.vue') },
      { path: 'books', component: () => import('src/pages/BooksPage.vue') },
      { path: 'vocabulary', component: () => import('src/pages/VocabularyPage.vue') },
      {
        path: 'practice/session/:kind(words|listening|typing|vocab-test|drill)',
        component: () => import('src/pages/PracticeSessionPage.vue'),
      },
      {
        path: 'practice/books/:bookId(\\d+)',
        component: () => import('src/pages/PracticePage.vue'),
      },
      {
        path: 'practice/:view(books|mistakes|favorites|mastery|listening|typing|drills|stats|plan|vocab-test|stories)?',
        component: () => import('src/pages/PracticePage.vue'),
      },
      {
        path: 'books/:id/settings/:setting(terms|characters|memory|translation|update)',
        component: () => import('src/pages/BookDetailsPage.vue'),
      },
      { path: 'books/:id', component: () => import('src/pages/BookDetailsPage.vue') },
      { path: 'ai', component: () => import('src/pages/AIPage.vue') },
      { path: 'settings', component: () => import('src/pages/SettingsPage.vue') },
      { path: 'help/:docId?', component: () => import('src/pages/HelpPage.vue') },
    ],
  },

  // Always leave this as last one,
  // but you can also remove it
  {
    path: '/:catchAll(.*)*',
    component: () => import('src/pages/NotFoundPage.vue'),
  },
];

export default routes;
