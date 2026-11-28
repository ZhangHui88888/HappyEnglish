<script setup lang="ts">
/** Fields of the plan generator: book, start chapter, start date, pace, daily review. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Checkbox from 'primevue/checkbox';
import InputNumber from 'primevue/inputnumber';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type {
  GeneratorErrors,
  GeneratorField,
  PlanGeneratorForm,
  PlanPaceKind,
} from 'src/services/practice/plan/plan-generator';
import PlanDateField from './PlanDateField.vue';
import PlanFormField from './PlanFormField.vue';
import { patchField } from './plan-model-field';
import type { PlanOption } from './usePlanGenerator';

const props = defineProps<{
  form: PlanGeneratorForm;
  errors: GeneratorErrors;
  bookOptions: PlanOption[];
  chapterOptions: PlanOption[];
  chaptersLoading: boolean;
  chaptersError?: unknown;
}>();
const emit = defineEmits<{ patch: [change: Partial<PlanGeneratorForm>]; retryChapters: [] }>();

const { t } = useI18n();
const id = useId();
const ids = {
  book: `${id}-book`,
  from: `${id}-from`,
  start: `${id}-start`,
  pace: `${id}-pace`,
  amount: `${id}-amount`,
  review: `${id}-review`,
};
const PER_DAY = PRACTICE_LIMITS.planChaptersPerDay;
const PACES: readonly PlanPaceKind[] = ['chapters', 'target'];

const field = <K extends keyof PlanGeneratorForm>(key: K) =>
  patchField(
    () => props.form,
    key,
    (change) => emit('patch', change),
  );
const bookId = field('bookId');
const fromPosition = field('fromPosition');
const startDate = field('startDate');
const pace = field('pace');
const chaptersPerDay = field('chaptersPerDay');
const targetDate = field('targetDate');
const withReview = field('withReview');

const paceOptions = computed(() =>
  PACES.map((value) => ({ value, label: t(`practice.plan.generator.paces.${value}`) })),
);
const amountLabel = computed(() => t(`practice.plan.generator.paces.${pace.value}`));

function message(field: GeneratorField): string {
  const error = props.errors[field];
  return error ? t(`practice.plan.errors.${error}`, { min: PER_DAY.min, max: PER_DAY.max }) : '';
}
</script>

<template>
  <div class="plan-form">
    <PlanFormField
      v-slot="{ invalid, describedBy }"
      :label="t('practice.common.labels.book')"
      :input-id="ids.book"
      :error="message('book')"
    >
      <Select
        v-model="bookId"
        :label-id="ids.book"
        :aria-labelledby="`${ids.book}-label`"
        :options="bookOptions"
        option-label="label"
        option-value="value"
        :placeholder="t('practice.plan.generator.chooseBook')"
        :invalid="invalid"
        :pt="{ label: { 'aria-describedby': describedBy } }"
        filter
        fluid
      />
    </PlanFormField>
    <div class="plan-form__pair">
      <PlanFormField :label="t('practice.plan.generator.startChapter')" :input-id="ids.from">
        <PracticeAsyncState
          :loading="chaptersLoading"
          :error="chaptersError"
          @retry="emit('retryChapters')"
        >
          <Select
            v-model="fromPosition"
            :label-id="ids.from"
            :aria-labelledby="`${ids.from}-label`"
            :options="chapterOptions"
            option-label="label"
            option-value="value"
            :placeholder="t('practice.plan.generator.startChapterAuto')"
            :disabled="bookId === undefined"
            show-clear
            fluid
          />
        </PracticeAsyncState>
      </PlanFormField>
      <PlanDateField
        v-model="startDate"
        :label="t('practice.plan.fields.startDate')"
        :input-id="ids.start"
        :error="message('startDate')"
      />
    </div>
    <div class="plan-form__pair">
      <PlanFormField :label="t('practice.plan.generator.pace')" :input-id="ids.pace" group>
        <SelectButton
          v-model="pace"
          :options="paceOptions"
          option-label="label"
          option-value="value"
          :allow-empty="false"
        />
      </PlanFormField>
      <PlanFormField
        v-if="pace === 'chapters'"
        v-slot="{ invalid, describedBy }"
        :label="amountLabel"
        :input-id="ids.amount"
        :error="message('pace')"
      >
        <InputNumber
          v-model="chaptersPerDay"
          :input-id="ids.amount"
          :min="PER_DAY.min"
          :max="PER_DAY.max"
          :invalid="invalid"
          :pt="{ pcInputText: { root: { 'aria-describedby': describedBy } } }"
          show-buttons
          button-layout="horizontal"
          fluid
        />
      </PlanFormField>
      <PlanDateField
        v-else
        v-model="targetDate"
        :label="amountLabel"
        :input-id="ids.amount"
        :error="message('pace')"
        :min="startDate"
      />
    </div>
    <div class="plan-generator-fields__check">
      <Checkbox v-model="withReview" :input-id="ids.review" binary />
      <label :for="ids.review">{{ t('practice.plan.generator.withReview') }}</label>
    </div>
  </div>
</template>

<style scoped src="./plan-form.css"></style>

<style scoped>
.plan-generator-fields__check {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: rgb(var(--ui-ink));
  font-size: 0.9rem;
}
</style>
