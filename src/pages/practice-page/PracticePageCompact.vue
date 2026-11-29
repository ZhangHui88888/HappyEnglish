<script setup lang="ts">
/**
 * Tablet and phone shell of the practice page: a compact heading, one scrolling row of sections
 * and the current view. On phones the heading is read out but not shown (the active section of
 * the row already names the view) and the row stays in view while the content scrolls.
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
  gap: 0.6rem;
  padding: 0 1rem 1.5rem;
}

.practice-compact--mobile .practice-compact__header {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* The row bleeds to the screen edges, sticks under the top bar and fades where it continues. */
.practice-compact--mobile :deep(.practice-nav--scrollable) {
  position: sticky;
  top: 0;
  z-index: 3;
  margin: 0 -1rem;
  padding: 0.6rem 1rem;
  background: var(--ui-bg);
  border-bottom: 1px solid var(--ui-border);
  scrollbar-width: none;
  scroll-padding-inline: 1rem;
  -webkit-mask-image: linear-gradient(
    to right,
    transparent,
    #000 0.75rem,
    #000 calc(100% - 1.75rem),
    transparent
  );
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 0.75rem,
    #000 calc(100% - 1.75rem),
    transparent
  );
}

.practice-compact--mobile :deep(.practice-nav--scrollable::-webkit-scrollbar) {
  display: none;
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

.practice-compact__body {
  min-width: 0;
}
</style>
