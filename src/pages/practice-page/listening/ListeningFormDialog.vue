<script setup lang="ts">
/** Dialog frame of the listening forms: fields (default slot), request error, cancel and submit. */
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import { practiceErrorKey } from 'src/services/practice-error';
import ListeningInlineMessage from './ListeningInlineMessage.vue';

defineProps<{
  visible: boolean;
  header: string;
  submitLabel: string;
  saving: boolean;
  /** Failure of the newest request; `undefined` when there is none. */
  error?: unknown;
}>();

const emit = defineEmits<{
  'update:visible': [value: boolean];
  submit: [];
  clearError: [];
}>();

const { t } = useI18n();
/** The submit button sits in the dialog footer, outside the form, and points at it by id. */
const formId = useId();
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="header"
    desktop-width="36rem"
    :closable="!saving"
    @update:visible="emit('update:visible', $event)"
  >
    <form :id="formId" class="listening-form" novalidate @submit.prevent="emit('submit')">
      <slot />
      <ListeningInlineMessage
        v-if="error !== undefined"
        tone="danger"
        :text="t(practiceErrorKey(error))"
        @dismiss="emit('clearError')"
      />
    </form>
    <template #footer>
      <Button
        severity="secondary"
        text
        :label="t('practice.common.actions.cancel')"
        :disabled="saving"
        @click="emit('update:visible', false)"
      />
      <Button
        type="submit"
        :form="formId"
        icon="pi pi-check"
        :label="submitLabel"
        :loading="saving"
      />
    </template>
  </AdaptiveDialog>
</template>

<style scoped>
.listening-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
</style>
