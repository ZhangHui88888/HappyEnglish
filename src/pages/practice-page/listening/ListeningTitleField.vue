<script setup lang="ts">
/**
 * Title input of a listening material (create and rename) with its validation message. It is the
 * first field of both dialogs, so it takes the focus when the dialog opens (`autofocus`).
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import InputText from 'primevue/inputtext';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import ListeningField from './ListeningField.vue';
import { titleProblem } from './listening-validation';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    /** Problems are shown once the user tried to submit. */
    showError: boolean;
    placeholder?: string | undefined;
  }>(),
  { placeholder: '' },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const { t } = useI18n();
const inputId = useId();

const error = computed(() => {
  const problem = props.showError ? titleProblem(props.modelValue) : undefined;
  return problem
    ? t(`practice.listening.titleField.${problem}`, { max: PRACTICE_LIMITS.materialTitleLength })
    : '';
});
const describedBy = computed(() => (error.value ? `${inputId}-error` : undefined));
</script>

<template>
  <ListeningField :label="t('practice.common.labels.title')" :control-id="inputId" :error="error">
    <InputText
      :id="inputId"
      :model-value="modelValue"
      :placeholder="placeholder"
      :invalid="error !== ''"
      :aria-describedby="describedBy"
      autocomplete="off"
      autofocus
      fluid
      @update:model-value="emit('update:modelValue', $event ?? '')"
    />
  </ListeningField>
</template>
