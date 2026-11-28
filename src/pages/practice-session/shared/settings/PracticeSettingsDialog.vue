<script setup lang="ts">
/**
 * Practice settings (API.md §4): `v-model:visible`, optional `tab` to open on, optional
 * `fields` listing the settings that apply to the calling practice (all of them by default).
 * Every change is written to the preferences store at once (the reader store for the accent),
 * so there is no save button. Registered on the overlay close stack: Escape closes this dialog
 * before it can leave an immersive session behind it; a word session waits while it is open.
 */
import { computed, ref, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import { useSessionHold } from 'src/composables/practice/sessions/useSessionHold';
import { useOverlayCloseStack } from 'src/composables/useOverlayCloseStack';
import SettingsAnswerTab from './SettingsAnswerTab.vue';
import SettingsDisplayTab from './SettingsDisplayTab.vue';
import SettingsReviewTab from './SettingsReviewTab.vue';
import SettingsShortcutsTab from './SettingsShortcutsTab.vue';
import SettingsSoundTab from './SettingsSoundTab.vue';
import {
  fieldFilter,
  provideFieldFilter,
  shownTabs,
  type PracticeSettingsField,
} from './settings-scope';
import { isPracticeSettingsTab, type PracticeSettingsTab } from './settings-tabs';

const props = defineProps<{
  visible: boolean;
  tab?: PracticeSettingsTab | undefined;
  fields?: readonly PracticeSettingsField[] | undefined;
}>();
const emit = defineEmits<{ 'update:visible': [value: boolean] }>();

const TAB_BODIES: Record<PracticeSettingsTab, Component> = {
  answer: SettingsAnswerTab,
  sound: SettingsSoundTab,
  display: SettingsDisplayTab,
  review: SettingsReviewTab,
  shortcuts: SettingsShortcutsTab,
};

const { t } = useI18n();
const tabs = computed(() =>
  shownTabs(props.fields).map((value) => ({ value, label: t(`practice.settings.tabs.${value}`) })),
);
const selectedTab = ref<PracticeSettingsTab>(props.tab ?? 'answer');
/** The selected tab, or the first one when the practice offers nothing of it. */
const activeTab = computed(() =>
  tabs.value.some((item) => item.value === selectedTab.value)
    ? selectedTab.value
    : (tabs.value[0]?.value ?? selectedTab.value),
);

watch(
  () => [props.visible, props.tab] as const,
  ([visible, tab]) => {
    if (visible && tab) selectedTab.value = tab;
  },
);

function selectTab(value: string | number): void {
  if (isPracticeSettingsTab(value)) selectedTab.value = value;
}

function setVisible(value: boolean): void {
  emit('update:visible', value);
}

const open = computed(() => props.visible);
useOverlayCloseStack({ isOpen: open, onClose: () => setVisible(false) });
useSessionHold(open);
provideFieldFilter(fieldFilter(() => props.fields));
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="t('practice.settings.title')"
    desktop-width="44rem"
    @update:visible="setVisible"
  >
    <div class="practice-settings practice-controls">
      <p class="practice-settings__autosave">{{ t('practice.settings.autosave') }}</p>
      <Tabs :value="activeTab" scrollable lazy @update:value="selectTab">
        <TabList>
          <Tab v-for="item in tabs" :key="item.value" :value="item.value">{{ item.label }}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel v-for="item in tabs" :key="item.value" :value="item.value">
            <component :is="TAB_BODIES[item.value]" />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  </AdaptiveDialog>
</template>

<style scoped src="./practice-controls.css"></style>

<style scoped>
.practice-settings {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.practice-settings__autosave {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.practice-settings :deep(.p-tabpanels) {
  padding: 0.25rem 0 0.5rem;
}

.practice-settings :deep(.p-tab) {
  padding: 0.7rem 0.9rem;
  font-size: 0.88rem;
}
</style>
