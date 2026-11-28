<script setup lang="ts">
/**
 * Label, control (default slot) and error or hint of one dialog field. `group` labels a control
 * made of several elements (a button group, a picker) through `role="group"`. The slot gets
 * `invalid` and `describedBy` (the id of the error, else of the hint) for its control's
 * `aria-invalid` / `aria-describedby`; a group carries the description itself. The root is
 * marked `data-invalid` so a dialog can move the focus to its first invalid field.
 */
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    label: string;
    inputId: string;
    error?: string;
    hint?: string;
    /** Character counter such as "12/60", shown beside the label. */
    counter?: string;
    group?: boolean;
  }>(),
  { error: '', hint: '', counter: '', group: false },
);

defineSlots<{
  default(props: { invalid: boolean; describedBy: string | undefined }): unknown;
}>();

const errorId = computed(() => `${props.inputId}-error`);
const hintId = computed(() => `${props.inputId}-hint`);
const invalid = computed(() => props.error !== '');
const describedBy = computed(() => {
  if (invalid.value) return errorId.value;
  return props.hint ? hintId.value : undefined;
});
</script>

<template>
  <div
    class="plan-form-field"
    :role="group ? 'group' : undefined"
    :aria-labelledby="group ? `${inputId}-label` : undefined"
    :aria-describedby="group ? describedBy : undefined"
    :data-invalid="invalid ? 'true' : undefined"
  >
    <div class="plan-form-field__top">
      <label
        :id="`${inputId}-label`"
        class="plan-form-field__label"
        :for="group ? undefined : inputId"
      >
        {{ label }}
      </label>
      <span v-if="counter" class="plan-form-field__counter" aria-hidden="true">{{ counter }}</span>
    </div>
    <slot :invalid="invalid" :described-by="describedBy" />
    <small v-if="invalid" :id="errorId" class="plan-form-field__error">{{ error }}</small>
    <small v-else-if="hint" :id="hintId" class="plan-form-field__hint">{{ hint }}</small>
  </div>
</template>

<style scoped>
.plan-form-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
}

.plan-form-field__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.plan-form-field__label {
  color: rgb(var(--ui-ink));
  font-size: 0.85rem;
  font-weight: 600;
}

.plan-form-field__counter,
.plan-form-field__hint {
  color: var(--ui-muted);
  font-size: 0.75rem;
}

.plan-form-field__error {
  color: var(--color-danger);
  font-size: 0.78rem;
}
</style>
