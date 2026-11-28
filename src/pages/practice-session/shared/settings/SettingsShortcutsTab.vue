<script setup lang="ts">
/** The shortcut editor: every scope with its actions, capture of new combos, resets. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import SettingsShortcutRow from './SettingsShortcutRow.vue';
import { useShortcutRows } from './shortcut-rows';
import { useShortcutEditor } from './useShortcutEditor';

const { t } = useI18n();
const editor = useShortcutEditor();
const groups = useShortcutRows(editor);
</script>

<template>
  <div class="settings-tab settings-shortcuts">
    <div class="settings-shortcuts__head">
      <p class="settings-shortcuts__intro">{{ t('practice.settings.shortcutEditor.intro') }}</p>
      <Button
        class="settings-shortcuts__reset-all"
        :label="t('practice.settings.shortcutEditor.resetAll')"
        icon="pi pi-refresh"
        size="small"
        severity="secondary"
        outlined
        @click="editor.resetAll"
      />
    </div>
    <section
      v-for="group in groups"
      :key="group.scope"
      class="settings-shortcuts__scope"
      :data-scope="group.scope"
    >
      <h3 class="settings-shortcuts__title">{{ group.title }}</h3>
      <SettingsShortcutRow
        v-for="row in group.rows"
        :key="row.id"
        :row="row"
        @capture="editor.toggleCapture(row.id)"
        @clear="editor.clear(row.id)"
        @reset="editor.reset(row.id)"
      />
    </section>
  </div>
</template>

<style scoped>
.settings-shortcuts__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.5rem 0 0.25rem;
}

.settings-shortcuts__intro {
  flex: 1 1 16rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
  line-height: 1.45;
}

.settings-shortcuts__scope {
  padding-top: 0.9rem;
}

.settings-shortcuts__title {
  margin: 0 0 0.2rem;
  color: var(--ui-accent);
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
</style>
