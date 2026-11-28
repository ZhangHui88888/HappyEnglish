<script setup lang="ts">
/** A group of on/off settings, one switch per item, each labelled by its own text. */
import { useId } from 'vue';
import ToggleSwitch from 'primevue/toggleswitch';
import SettingsField from './SettingsField.vue';
import type { SettingsToggleItem } from './settings-fields';

defineProps<{ items: SettingsToggleItem[] }>();

const baseId = useId();
</script>

<template>
  <div class="settings-toggle-list">
    <SettingsField
      v-for="item in items"
      :key="item.id"
      :label="item.label"
      :hint="item.hint"
      :input-id="`${baseId}-${item.id}`"
    >
      <ToggleSwitch
        :input-id="`${baseId}-${item.id}`"
        :model-value="item.checked"
        :disabled="item.disabled"
        @update:model-value="item.set"
      />
    </SettingsField>
  </div>
</template>
