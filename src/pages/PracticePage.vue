<script setup lang="ts">
/** Dispatcher of the practice suite (`/practice`, `/practice/:view`, `/practice/books/:bookId`). */
import { computed } from 'vue';
import ConfirmDialog from 'primevue/confirmdialog';
import { useDeviceVariant } from 'src/composables/useDeviceVariant';
import { providePracticePage } from 'src/composables/practice-page/usePracticePage';
import PracticePageDesktop from './practice-page/PracticePageDesktop.vue';
import PracticePageTablet from './practice-page/PracticePageTablet.vue';
import PracticePageMobile from './practice-page/PracticePageMobile.vue';

providePracticePage();
const { variant } = useDeviceVariant();

const variantComponent = computed(() => {
  switch (variant.value) {
    case 'mobile':
      return PracticePageMobile;
    case 'tablet':
      return PracticePageTablet;
    case 'desktop':
    default:
      return PracticePageDesktop;
  }
});
</script>

<template>
  <component :is="variantComponent" />
  <ConfirmDialog group="practice" />
</template>
