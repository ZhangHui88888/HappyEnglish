<script setup lang="ts">
/** Desktop shell of the practice page: workbench header, section navigation, current view. */
import { useI18n } from 'vue-i18n';
import DesktopWorkbenchHeader from 'src/components/desktop/DesktopWorkbenchHeader.vue';
import PracticeSectionNav from './PracticeSectionNav.vue';
import PracticeViewOutlet from './PracticeViewOutlet.vue';
import { usePracticePageTitle } from './usePracticePageTitle';

const { t } = useI18n();
const title = usePracticePageTitle();
</script>

<template>
  <div class="practice-desktop">
    <DesktopWorkbenchHeader :eyebrow="t('workbench.practice')" :title="title" />
    <PracticeSectionNav />
    <main class="practice-desktop__body">
      <PracticeViewOutlet />
    </main>
  </div>
</template>

<style scoped>
.practice-desktop {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  height: 100%;
  min-height: 0;
  padding: 1.5rem 1.75rem 2rem;
  overflow-y: auto;
  background: var(--ui-bg);
  color: rgb(var(--ui-ink));
}

.practice-desktop__body {
  width: 100%;
  max-width: 72rem;
  min-width: 0;
}
</style>
