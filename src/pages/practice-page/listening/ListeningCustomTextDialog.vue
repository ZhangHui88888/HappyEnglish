<script setup lang="ts">
/** "Custom text": a title and pasted English text become a listening material. */
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Textarea from 'primevue/textarea';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { ListeningMaterialDetail } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import ListeningField from './ListeningField.vue';
import ListeningFormDialog from './ListeningFormDialog.vue';
import ListeningTitleField from './ListeningTitleField.vue';
import { textLength, textProblem, titleProblem, type TextProblem } from './listening-validation';
import { useDialogSubmit } from './useDialogSubmit';

defineProps<{ visible: boolean }>();

const emit = defineEmits<{
  'update:visible': [value: boolean];
  created: [material: ListeningMaterialDetail];
}>();

const { t, locale } = useI18n();
const textId = useId();
const { saving, error, attempted, submit, reset, clearError } = useDialogSubmit();
// The draft survives closing the dialog; it is cleared once the material exists.
const title = ref('');
const text = ref('');

const TEXT_MESSAGES: Record<TextProblem, string> = {
  required: 'practice.listening.customDialog.textRequired',
  tooLong: 'practice.listening.customDialog.textTooLong',
  notEnglish: 'practice.listening.customDialog.textNotEnglish',
};

const formatNumber = (value: number): string => new Intl.NumberFormat(locale.value).format(value);
const maxLength = computed(() => formatNumber(PRACTICE_LIMITS.materialTextLength));
const length = computed(() => textLength(text.value));
const overLimit = computed(() => length.value > PRACTICE_LIMITS.materialTextLength);
const counter = computed(() =>
  t('practice.listening.customDialog.counter', {
    count: formatNumber(length.value),
    max: maxLength.value,
  }),
);
/** Too much text is reported right away; the other problems after a submit attempt. */
const textError = computed(() => {
  const problem = textProblem(text.value);
  const shown = problem === 'tooLong' || attempted.value;
  return problem && shown ? t(TEXT_MESSAGES[problem], { max: maxLength.value }) : '';
});
const describedBy = computed(() => (textError.value ? `${textId}-error` : undefined));

const create = (): Promise<void> =>
  submit(!titleProblem(title.value) && !textProblem(text.value), async () => {
    const { material } = await PracticeListeningApi.createMaterial({
      title: title.value.trim(),
      text: text.value,
    });
    title.value = '';
    text.value = '';
    emit('created', material);
  });

const changeVisible = (value: boolean): void => {
  if (!value) reset();
  emit('update:visible', value);
};
</script>

<template>
  <ListeningFormDialog
    :visible="visible"
    :header="t('practice.listening.customDialog.title')"
    :submit-label="t('practice.listening.customDialog.create')"
    :saving="saving"
    :error="error"
    @update:visible="changeVisible"
    @submit="create"
    @clear-error="clearError"
  >
    <ListeningTitleField
      v-model="title"
      :show-error="attempted"
      :placeholder="t('practice.listening.customDialog.titlePlaceholder')"
    />
    <ListeningField
      :label="t('practice.listening.customDialog.textLabel')"
      :control-id="textId"
      :error="textError"
      :note="counter"
      :note-alert="overLimit"
    >
      <Textarea
        :id="textId"
        v-model="text"
        class="listening-custom-text__input"
        rows="10"
        lang="en"
        spellcheck="false"
        :placeholder="t('practice.listening.customDialog.textPlaceholder')"
        :invalid="textError !== ''"
        :aria-describedby="describedBy"
        fluid
      />
    </ListeningField>
  </ListeningFormDialog>
</template>

<style scoped>
.listening-custom-text__input {
  min-height: 12rem;
  resize: vertical;
  font-size: 0.9rem;
  line-height: 1.55;
}
</style>
