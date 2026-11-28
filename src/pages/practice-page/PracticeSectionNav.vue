<script setup lang="ts">
/**
 * Section navigation of the practice page, shared by the three device shells. Sections are
 * real links (they open in a new tab like any link); the last one leaves the suite for the
 * reading vocabulary page.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { injectPracticePage } from 'src/composables/practice-page/usePracticePage';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { practiceViewPath } from 'src/composables/practice/shared/usePracticeNavigation';
import type { PracticeView } from 'src/constants/practice';

withDefaults(
  defineProps<{
    /** One row that scrolls sideways (tablet, phone) instead of wrapping (desktop). */
    scrollable?: boolean;
  }>(),
  { scrollable: false },
);

const SECTIONS: ReadonlyArray<PracticeView | 'hub'> = [
  'hub',
  'books',
  'mistakes',
  'favorites',
  'mastery',
  'listening',
  'drills',
  'typing',
  'plan',
  'vocab-test',
  'stories',
  'stats',
];

const ctx = injectPracticePage();
const { t } = useI18n();
const { sectionLabel } = usePracticeLabels();
const strip = ref<HTMLElement | null>(null);

/** A book's page belongs to the word books section. */
const activeSection = computed(() => (ctx.view.value === 'book' ? 'books' : ctx.view.value));

const items = computed(() => [
  ...SECTIONS.map((section) => ({
    key: section,
    to: practiceViewPath(section),
    label: sectionLabel(section),
    current: section === activeSection.value ? ('page' as const) : undefined,
    leavesSuite: false,
  })),
  {
    key: 'vocabulary',
    to: '/vocabulary',
    label: sectionLabel('vocabulary'),
    current: undefined,
    leavesSuite: true,
  },
]);

/** Centres the active section in the scrolling row; changes nothing when the row wraps. */
function revealActiveSection(): void {
  const active = strip.value?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!strip.value || !active) return;
  strip.value.scrollLeft =
    active.offsetLeft - (strip.value.clientWidth - active.offsetWidth) / 2;
}

onMounted(revealActiveSection);
watch(activeSection, revealActiveSection, { flush: 'post' });
</script>

<template>
  <nav
    ref="strip"
    class="practice-nav"
    :class="{ 'practice-nav--scrollable': scrollable }"
    :aria-label="t('workbench.practice')"
  >
    <RouterLink
      v-for="item in items"
      :key="item.key"
      v-slot="{ href, navigate }"
      :to="item.to"
      custom
    >
      <a
        :href="href"
        class="practice-nav__item"
        :class="{ 'practice-nav__item--active': item.current }"
        :aria-current="item.current"
        @click="navigate"
      >
        <span>{{ item.label }}</span>
        <i v-if="item.leavesSuite" class="pi pi-arrow-up-right" aria-hidden="true" />
      </a>
    </RouterLink>
  </nav>
</template>

<style scoped>
/* The 4px padding keeps the focus ring of the links inside the scrolling row. */
.practice-nav {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 4px;
}

.practice-nav--scrollable {
  /* A flex item of the compact shell's column: without this it shrinks to its scrollbar. */
  flex-shrink: 0;
  flex-wrap: nowrap;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--ui-border) transparent;
}

.practice-nav__item {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.25rem;
  padding: 0.35rem 0.9rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--white-opacity-3);
  color: var(--ui-muted);
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.2;
  text-decoration: none;
  white-space: nowrap;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.practice-nav__item:hover {
  background: var(--white-opacity-8);
  color: rgb(var(--ui-ink));
}

.practice-nav__item:focus-visible {
  outline-offset: 2px;
}

.practice-nav__item--active,
.practice-nav__item--active:hover {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: rgb(var(--ui-ink));
  font-weight: 600;
}

.practice-nav__item .pi {
  font-size: 0.7rem;
}

@media (prefers-reduced-motion: reduce) {
  .practice-nav__item {
    transition: none;
  }
}
</style>
