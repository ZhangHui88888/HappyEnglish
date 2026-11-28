<script setup lang="ts">
/** Fields of the task dialog: title, type, dates and repeat rule, linked resource, note. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import Textarea from 'primevue/textarea';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import type { PlanRepeatRule } from 'src/models/practice-plan';
import {
  PLAN_TASK_TYPES,
  type PlanTaskErrors,
  type PlanTaskField,
  type PlanTaskForm,
} from 'src/services/practice/plan/plan-task-form';
import PlanDateField from './PlanDateField.vue';
import PlanFormField from './PlanFormField.vue';
import PlanTaskResourceField from './PlanTaskResourceField.vue';
import { patchField } from './plan-model-field';
import { PLAN_TASK_ICONS } from './plan-view-types';

const props = defineProps<{ form: PlanTaskForm; errors: PlanTaskErrors }>();
const emit = defineEmits<{ patch: [change: Partial<PlanTaskForm>] }>();

const { t } = useI18n();
const id = useId();
const ids = {
  title: `${id}-title`,
  type: `${id}-type`,
  start: `${id}-start`,
  repeat: `${id}-repeat`,
  end: `${id}-end`,
  note: `${id}-note`,
};
const TITLE_MAX = PRACTICE_LIMITS.planTitleLength;
const NOTE_MAX = PRACTICE_LIMITS.planNoteLength;
/** `{max}` of the error messages per field. */
const ERROR_MAX: Partial<Record<PlanTaskField, number>> = {
  title: TITLE_MAX,
  note: NOTE_MAX,
  resource: PRACTICE_LIMITS.planChapterPositions,
};
const REPEAT_RULES: readonly PlanRepeatRule[] = ['once', 'daily'];

const field = <K extends keyof PlanTaskForm>(key: K) =>
  patchField(
    () => props.form,
    key,
    (change) => emit('patch', change),
  );
const title = field('title');
const taskType = field('taskType');
const startDate = field('startDate');
const repeatRule = field('repeatRule');
const endDate = field('endDate');
const bookId = field('bookId');
const chapters = field('chapters');
const materialId = field('materialId');
const note = field('note');

const typeOptions = computed(() =>
  PLAN_TASK_TYPES.map((value) => ({
    value,
    label: t(`practice.plan.types.${value}`),
    icon: PLAN_TASK_ICONS[value],
  })),
);
const repeatOptions = computed(() =>
  REPEAT_RULES.map((value) => ({ value, label: t(`practice.plan.repeat.${value}`) })),
);
const typeIcon = computed(() => PLAN_TASK_ICONS[props.form.taskType]);

function message(field: PlanTaskField): string {
  const error = props.errors[field];
  return error ? t(`practice.plan.errors.${error}`, { max: ERROR_MAX[field] ?? 0 }) : '';
}
</script>

<template>
  <div class="plan-form">
    <PlanFormField
      v-slot="{ invalid, describedBy }"
      :label="t('practice.plan.fields.title')"
      :input-id="ids.title"
      :error="message('title')"
      :counter="`${title.length}/${TITLE_MAX}`"
    >
      <InputText
        :id="ids.title"
        :model-value="title"
        :maxlength="TITLE_MAX"
        :invalid="invalid"
        :aria-describedby="describedBy"
        fluid
        @update:model-value="title = $event ?? ''"
      />
    </PlanFormField>
    <PlanFormField :label="t('practice.plan.fields.type')" :input-id="ids.type">
      <Select
        v-model="taskType"
        :label-id="ids.type"
        :aria-labelledby="`${ids.type}-label`"
        :options="typeOptions"
        option-label="label"
        option-value="value"
        fluid
      >
        <template #value="{ value }">
          <span class="plan-task-fields__type">
            <i :class="typeIcon" aria-hidden="true" />{{ t(`practice.plan.types.${value}`) }}
          </span>
        </template>
        <template #option="{ option }">
          <span class="plan-task-fields__type">
            <i :class="option.icon" aria-hidden="true" />{{ option.label }}
          </span>
        </template>
      </Select>
    </PlanFormField>
    <div class="plan-form__pair">
      <PlanDateField
        v-model="startDate"
        :label="t('practice.plan.fields.startDate')"
        :input-id="ids.start"
        :error="message('startDate')"
      />
      <PlanFormField :label="t('practice.plan.fields.repeat')" :input-id="ids.repeat" group>
        <SelectButton
          v-model="repeatRule"
          :options="repeatOptions"
          option-label="label"
          option-value="value"
          :allow-empty="false"
        />
      </PlanFormField>
    </div>
    <PlanDateField
      v-if="repeatRule === 'daily'"
      v-model="endDate"
      :label="t('practice.plan.fields.endDate')"
      :input-id="ids.end"
      :error="message('endDate')"
      :hint="t('practice.plan.fields.endDateHint')"
      :min="startDate"
    />
    <PlanTaskResourceField
      v-model:book-id="bookId"
      v-model:chapters="chapters"
      v-model:material-id="materialId"
      :task-type="taskType"
      :error="message('resource')"
    />
    <PlanFormField
      v-slot="{ invalid, describedBy }"
      :label="t('practice.plan.fields.note')"
      :input-id="ids.note"
      :error="message('note')"
      :counter="`${note.length}/${NOTE_MAX}`"
    >
      <Textarea
        :id="ids.note"
        v-model="note"
        :maxlength="NOTE_MAX"
        :invalid="invalid"
        :aria-describedby="describedBy"
        rows="3"
        fluid
      />
    </PlanFormField>
  </div>
</template>

<style scoped src="./plan-form.css"></style>

<style scoped>
.plan-task-fields__type {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
