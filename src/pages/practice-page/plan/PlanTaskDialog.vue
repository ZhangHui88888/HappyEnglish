<script setup lang="ts">
/** Add, edit or create-from-template dialog of a plan task, with "save as common task". */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { practiceErrorKey } from 'src/services/practice-error';
import PlanTaskFormFields from './PlanTaskFormFields.vue';
import { focusFirstInvalid } from './plan-form-focus';
import type { PlanTaskDraft } from './plan-view-types';
import { usePlanTaskDialog, type PlanSaveKind } from './usePlanTaskDialog';

const props = defineProps<{ visible: boolean; draft: PlanTaskDraft }>();
const emit = defineEmits<{ 'update:visible': [visible: boolean]; saved: [kind: PlanSaveKind] }>();

const { t } = useI18n();

const close = (): void => emit('update:visible', false);
const { prepared, form, patchForm, shownErrors, saving, saveError, open, save } = usePlanTaskDialog(
  () => props.draft,
  (kind) => {
    emit('saved', kind);
    close();
  },
);
const { loading: preparing, error: prepareError, reload: prepareAgain } = prepared;

watch(
  () => props.visible,
  (visible) => {
    if (visible) open();
  },
  { immediate: true },
);

const header = computed(() => t(`practice.plan.dialog.${props.draft.mode}Title`));
/** A template used as it is would only be stored twice. */
const offersTemplate = computed(() => props.draft.mode !== 'fromTemplate');
const blocked = computed(() => saving.value || preparing.value || prepareError.value !== undefined);
const saveErrorText = computed(() =>
  saveError.value === undefined ? '' : t(practiceErrorKey(saveError.value)),
);

const formRoot = ref<HTMLElement | null>(null);

/** A form with errors is not saved; the focus goes to its first invalid field. */
async function onSave(asTemplate: boolean): Promise<void> {
  await save(asTemplate);
  await focusFirstInvalid(formRoot.value, shownErrors.value);
}
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="header"
    :eyebrow="t('practice.plan.title')"
    desktop-width="36rem"
    :closable="!saving"
    @update:visible="emit('update:visible', $event)"
  >
    <PracticeAsyncState :loading="preparing" :error="prepareError" @retry="prepareAgain">
      <div ref="formRoot" class="plan-form">
        <PlanTaskFormFields :form="form" :errors="shownErrors" @patch="patchForm" />
        <p v-if="saveErrorText" class="plan-form__error" role="alert">{{ saveErrorText }}</p>
      </div>
    </PracticeAsyncState>
    <template #footer>
      <div class="plan-form__footer">
        <Button
          :label="t('practice.common.actions.cancel')"
          severity="secondary"
          text
          :disabled="saving"
          @click="close"
        />
        <Button
          v-if="offersTemplate"
          :label="t('practice.plan.actions.saveAsTemplate')"
          icon="pi pi-bookmark"
          severity="secondary"
          outlined
          :disabled="blocked"
          @click="onSave(true)"
        />
        <Button
          :label="t('practice.common.actions.save')"
          icon="pi pi-check"
          :loading="saving"
          :disabled="blocked"
          @click="onSave(false)"
        />
      </div>
    </template>
  </AdaptiveDialog>
</template>

<style scoped src="./plan-form.css"></style>
