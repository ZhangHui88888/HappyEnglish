<script setup lang="ts">
/**
 * Tabs of a list view, coloured with the theme tokens. The content of each tab is the slot
 * named after its value; with `lazy` only the open tab's content exists.
 */
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import type { ListTab } from './word-list-format';

withDefaults(
  defineProps<{
    value: string;
    tabs: readonly ListTab[];
    lazy?: boolean | undefined;
  }>(),
  { lazy: false },
);

const emit = defineEmits<{ 'update:value': [value: string] }>();
</script>

<template>
  <Tabs
    class="list-tabs"
    :value="value"
    :lazy="lazy"
    @update:value="emit('update:value', String($event))"
  >
    <TabList>
      <Tab v-for="tab in tabs" :key="tab.value" :value="tab.value">
        <span>{{ tab.label }}</span>
        <span v-if="tab.count !== undefined" class="list-tabs__count">{{ tab.count }}</span>
      </Tab>
    </TabList>
    <TabPanels>
      <TabPanel v-for="tab in tabs" :key="tab.value" :value="tab.value">
        <slot :name="tab.value" />
      </TabPanel>
    </TabPanels>
  </Tabs>
</template>

<style scoped>
.list-tabs {
  --p-tabs-tablist-background: transparent;
  --p-tabs-tablist-border-color: var(--ui-border);
  --p-tabs-tab-background: transparent;
  --p-tabs-tab-hover-background: transparent;
  --p-tabs-tab-active-background: transparent;
  --p-tabs-tab-border-color: var(--ui-border);
  --p-tabs-tab-hover-border-color: var(--ui-border);
  --p-tabs-tab-active-border-color: var(--ui-accent);
  --p-tabs-tab-color: var(--ui-muted);
  --p-tabs-tab-hover-color: rgb(var(--ui-ink));
  --p-tabs-tab-active-color: var(--ui-accent);
  --p-tabs-tab-padding: 0.7rem 1rem;
  --p-tabs-active-bar-background: var(--ui-accent);
  --p-tabs-nav-button-background: var(--ui-bg);
  --p-tabs-nav-button-color: var(--ui-muted);
  --p-tabs-tabpanel-background: transparent;
  --p-tabs-tabpanel-color: rgb(var(--ui-ink));
  --p-tabs-tabpanel-padding: 1rem 0 0;
  min-width: 0;
}

.list-tabs :deep(.p-tab) {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.list-tabs :deep(.p-tab:focus-visible) {
  outline: 2px solid var(--ui-accent);
  outline-offset: -3px;
}

.list-tabs__count {
  min-width: 1.4rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--white-opacity-8);
  color: var(--ui-muted);
  font-size: 0.74rem;
  line-height: 1.35rem;
  text-align: center;
}

.list-tabs :deep(.p-tab-active) .list-tabs__count {
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

@media (prefers-reduced-motion: reduce) {
  .list-tabs :deep(.p-tab),
  .list-tabs :deep(.p-tablist-active-bar) {
    transition: none;
  }
}
</style>
