<script setup lang="ts">
/** Generates one task per day for the chapters of a word book (SPEC 6.16). */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { PlanGenerateResult } from 'src/models/practice-plan';
import PlanGeneratorFields from './PlanGeneratorFields.vue';
import PlanGeneratorPreview from './PlanGeneratorPreview.vue';
import { focusFirstInvalid } from './plan-form-focus';
import { usePlanGenerator } from './usePlanGenerator';

const props = defineProps<{ visible: boolean; defaultDate: string }>();
const emit = defineEmits<{
  'update:visible': [visible: boolean];
  /** `replaced`: tasks of an older generated plan were deleted for this one. */
  generated: [result: PlanGenerateResult, replaced: boolean];
}>();

const { t } = useI18n();
const { sectionLabel } = usePracticeLabels();
const {
  form,
  patchForm,
  books,
  chapters,
  chapterOptions,
  shownErrors,
  preview,
  nothingLeft,
  saving,
  errorText,
  open,
  submit,
} = usePlanGenerator((result, replaced) => emit('generated', result, replaced));
const { data: bookOptions, loading: booksLoading, error: booksError, reload: reloadBooks } = books;
const { loading: chaptersLoading, error: chaptersError, reload: reloadChapters } = chapters;

watch(
  () => props.visible,
  (visible) => {
    if (visible) open(props.defaultDate);
  },
  { immediate: true },
);

const options = computed(() => bookOptions.value ?? []);
const noBooksText = computed(() =>
  t('practice.plan.generator.noBooks', { section: sectionLabel('books') }),
);

const formRoot = ref<HTMLElement | null>(null);

/** A form with errors generates nothing; the focus goes to its first invalid field. */
async function onSubmit(): Promise<void> {
  await submit();
  await focusFirstInvalid(formRoot.value, shownErrors.value);
}
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    :header="t('practice.plan.generator.title')"
    :eyebrow="t('practice.plan.title')"
    desktop-width="34rem"
    :closable="!saving"
    @update:visible="emit('update:visible', $event)"
  >
    <PracticeAsyncState
      :loading="booksLoading"
      :error="booksError"
      :empty="options.length === 0"
      :empty-text="noBooksText"
      @retry="reloadBooks"
    >
      <div ref="formRoot" class="plan-form">
        <p class="plan-form__intro">{{ t('practice.plan.generator.intro') }}</p>
        <PlanGeneratorFields
          :form="form"
          :errors="shownErrors"
          :book-options="options"
          :chapter-options="chapterOptions"
          :chapters-loading="chaptersLoading"
          :chapters-error="chaptersError"
          @patch="patchForm"
          @retry-chapters="reloadChapters"
        />
        <PlanGeneratorPreview :preview="preview" :nothing-left="nothingLeft" />
        <p v-if="errorText" class="plan-form__error" role="alert">{{ errorText }}</p>
      </div>
    </PracticeAsyncState>
    <template #footer>
      <div class="plan-form__footer">
        <Button
          :label="t('practice.common.actions.cancel')"
          severity="secondary"
          text
          :disabled="saving"
          @click="emit('update:visible', false)"
        />
        <Button
          :label="t('practice.plan.generator.submit')"
          icon="pi pi-sparkles"
          :loading="saving"
          :disabled="options.length === 0"
          @click="onSubmit"
        />
      </div>
    </template>
  </AdaptiveDialog>
</template>

<style scoped src="./plan-form.css"></style>
