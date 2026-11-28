<script setup lang="ts">
/**
 * A date field of the plan dialogs: label, the browser's own date picker (`YYYY-MM-DD`, in the
 * look of the PrimeVue inputs) and its error or hint. The plan uses no PrimeVue DatePicker,
 * whose texts are not localised (SPEC 6.16).
 */
import PlanFormField from './PlanFormField.vue';

const model = defineModel<string>({ required: true });

withDefaults(
  defineProps<{ label: string; inputId: string; error?: string; hint?: string; min?: string }>(),
  { error: '', hint: '', min: '' },
);
</script>

<template>
  <PlanFormField
    v-slot="{ invalid, describedBy }"
    :label="label"
    :input-id="inputId"
    :error="error"
    :hint="hint"
  >
    <input
      :id="inputId"
      v-model="model"
      type="date"
      class="p-inputtext p-component plan-date-field"
      :min="min || undefined"
      :aria-invalid="invalid"
      :aria-describedby="describedBy"
    />
  </PlanFormField>
</template>

<style scoped>
.plan-date-field {
  width: 100%;
  min-width: 0;
  font: inherit;
}

.plan-date-field[aria-invalid='true'] {
  border-color: var(--color-danger);
}
</style>
