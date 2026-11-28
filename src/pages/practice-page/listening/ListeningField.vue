<script setup lang="ts">
/** Label, control (default slot), an optional note beside the label and the field's problem. */
withDefaults(
  defineProps<{
    label: string;
    /** Id of the control in the slot; the problem text gets `<controlId>-error`. */
    controlId: string;
    error?: string | undefined;
    note?: string | undefined;
    /** Shows the note as a problem, e.g. a character counter above its limit. */
    noteAlert?: boolean | undefined;
  }>(),
  { error: '', note: '', noteAlert: false },
);
</script>

<template>
  <div class="listening-field">
    <div class="listening-field__head">
      <label class="listening-field__label" :for="controlId">{{ label }}</label>
      <span v-if="note" class="listening-field__note" :class="{ 'is-alert': noteAlert }">
        {{ note }}
      </span>
    </div>
    <slot />
    <small v-if="error" :id="`${controlId}-error`" class="listening-field__error">
      {{ error }}
    </small>
  </div>
</template>

<style scoped>
.listening-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.listening-field__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.listening-field__label {
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
  font-weight: 600;
}

.listening-field__note {
  color: var(--ui-muted);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}

.listening-field__note.is-alert,
.listening-field__error {
  color: var(--color-danger);
}

.listening-field__error {
  font-size: 0.8rem;
  line-height: 1.4;
}
</style>
