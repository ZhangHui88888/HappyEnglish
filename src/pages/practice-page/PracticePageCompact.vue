<script setup lang="ts">
/**
 * Tablet and phone shell of the practice page: a compact heading, one scrolling row of sections
 * and the current view. The two devices differ only in spacing.
 */
import { useI18n } from 'vue-i18n';
import PracticeSectionNav from './PracticeSectionNav.vue';
import PracticeViewOutlet from './PracticeViewOutlet.vue';
import { usePracticePageTitle } from './usePracticePageTitle';

defineProps<{ device: 'tablet' | 'mobile' }>();

const { t } = useI18n();
const title = usePracticePageTitle();
</script>

<template>
  <div class="practice-compact" :class="`practice-compact--${device}`">
    <header class="practice-compact__header">
      <span class="practice-compact__eyebrow">{{ t('workbench.practice') }}</span>
      <h1 class="practice-compact__title">{{ title }}</h1>
    </header>
    <PracticeSectionNav scrollable />
    <main class="practice-compact__body">
      <PracticeViewOutlet />
    </main>
  </div>
</template>

<style scoped>
.practice-compact {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  background: var(--ui-bg);
  color: rgb(var(--ui-ink));
}

.practice-compact--tablet {
  padding: 1.25rem 1.5rem 1.75rem;
}

.practice-compact--mobile {
  padding: 0.85rem 0.85rem 1.25rem;
}

.practice-compact__header {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.practice-compact__eyebrow {
  color: var(--ui-muted);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.practice-compact__title {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 650;
  line-height: 1.3;
}

.practice-compact--mobile .practice-compact__title {
  font-size: 1.15rem;
}

.practice-compact__body {
  min-width: 0;
}
</style>
