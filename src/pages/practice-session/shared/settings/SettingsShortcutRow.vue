<script setup lang="ts">
/**
 * One action of the shortcut editor: its label, its combo (a button that starts capturing the
 * new keys, or plain text with a lock for fixed actions), "remove" and "reset", and an inline
 * message when a combo was refused or types text.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { ShortcutRowView } from './shortcut-rows';

const props = defineProps<{ row: ShortcutRowView }>();
const emit = defineEmits<{ capture: []; clear: []; reset: [] }>();

const { t } = useI18n();
const uid = useId();
const labelId = `${uid}-label`;
const comboId = `${uid}-combo`;

const comboText = computed(() =>
  props.row.capturing ? t('practice.settings.shortcutEditor.press') : props.row.keys,
);
</script>

<template>
  <div class="shortcut-row" :data-action="row.id">
    <span :id="labelId" class="shortcut-row__label">{{ row.label }}</span>
    <div class="shortcut-row__keys">
      <span v-if="row.fixed" class="shortcut-row__fixed">
        <kbd class="shortcut-row__kbd">{{ row.keys }}</kbd>
        <i
          class="pi pi-lock shortcut-row__lock"
          role="img"
          :aria-label="t('practice.settings.shortcutEditor.fixed')"
        />
      </span>
      <template v-else>
        <Button
          :id="comboId"
          class="shortcut-row__combo"
          :class="{ 'shortcut-row__combo--capturing': row.capturing }"
          :label="comboText"
          size="small"
          severity="secondary"
          outlined
          :aria-labelledby="`${labelId} ${comboId}`"
          :aria-pressed="row.capturing"
          @click="emit('capture')"
        />
        <Button
          v-if="row.removable"
          class="shortcut-row__clear"
          icon="pi pi-ban"
          size="small"
          severity="secondary"
          text
          rounded
          :aria-label="t('practice.settings.shortcutEditor.clear', { action: row.label })"
          @click="emit('clear')"
        />
        <Button
          v-if="row.overridden"
          class="shortcut-row__reset"
          icon="pi pi-undo"
          size="small"
          severity="secondary"
          text
          rounded
          :aria-label="t('practice.settings.shortcutEditor.reset', { action: row.label })"
          @click="emit('reset')"
        />
      </template>
    </div>
    <p
      v-if="row.message"
      class="shortcut-row__message"
      :class="`shortcut-row__message--${row.tone}`"
      role="status"
    >
      {{ row.message }}
    </p>
  </div>
</template>

<style scoped>
.shortcut-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem 0.75rem;
  padding: 0.45rem 0;
  border-bottom: 1px solid var(--ui-border);
}

.shortcut-row__label {
  flex: 1 1 12rem;
  min-width: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.88rem;
}

.shortcut-row__keys {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.15rem;
}

.shortcut-row__fixed {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--ui-muted);
}

.shortcut-row__kbd {
  padding: 0.2rem 0.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.35rem;
  background: var(--white-opacity-5);
  color: rgb(var(--ui-ink));
  font-family: inherit;
  font-size: 0.8rem;
}

.shortcut-row__lock {
  font-size: 0.75rem;
}

.shortcut-row__combo {
  min-width: 6.5rem;
  font-variant-numeric: tabular-nums;
}

/* Under the keys box so it outranks PrimeVue's outlined-button colours, injected later. */
.shortcut-row__keys .shortcut-row__combo--capturing {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

.shortcut-row__message {
  flex: 1 0 100%;
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.4;
}

.shortcut-row__message--error {
  color: var(--color-danger);
}

.shortcut-row__message--warning {
  color: var(--color-warning-200);
}
</style>
