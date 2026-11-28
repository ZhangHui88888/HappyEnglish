<script setup lang="ts">
/**
 * One setting: its label and explanatory hint, with the control in the default slot. The
 * control sits beside the text and wraps below it when the row gets narrow.
 */
withDefaults(
  defineProps<{
    label: string;
    hint?: string | undefined;
    /** Id of the control's input, for a label that focuses it. */
    inputId?: string | undefined;
    /** Id of the label itself, for controls that refer to it with `aria-labelledby`. */
    labelId?: string | undefined;
  }>(),
  { hint: '', inputId: undefined, labelId: undefined },
);
</script>

<template>
  <div class="settings-field">
    <div class="settings-field__text">
      <label :id="labelId" class="settings-field__label" :for="inputId">{{ label }}</label>
      <p v-if="hint" class="settings-field__hint">{{ hint }}</p>
    </div>
    <div class="settings-field__control">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.settings-field {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.7rem 0;
  border-bottom: 1px solid var(--ui-border);
}

.settings-field__text {
  display: flex;
  flex: 1 1 15rem;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.settings-field__label {
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.4;
}

.settings-field__hint {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.45;
}

.settings-field__control {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  max-width: 100%;
}
</style>
