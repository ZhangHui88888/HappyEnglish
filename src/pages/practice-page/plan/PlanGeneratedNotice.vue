<script setup lang="ts">
/**
 * "Plan created for … – …" with undo, which deletes the generated plan again. A plan that
 * replaced an older one offers no undo: deleting it would not bring the replaced tasks back.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { PlanGenerateResult } from 'src/models/practice-plan';
import { practiceErrorKey } from 'src/services/practice-error';
import { PracticePlanApi } from 'src/services/practice-plan-api';
import { formatLocalDate } from 'src/services/practice/plan/plan-format';

const props = defineProps<{ result: PlanGenerateResult; undoable: boolean }>();
const emit = defineEmits<{ undone: []; dismiss: [] }>();

const { t, locale } = useI18n();
const busy = ref(false);
const error = ref<unknown>();

const text = computed(() => {
  // The review task starts on the first day too, so the start dates span the whole plan.
  const dates = props.result.tasks.map((task) => task.startDate).sort();
  const format = (date = ''): string =>
    date ? formatLocalDate(date, locale.value, { dateStyle: 'medium' }) : '';
  return t('practice.plan.generator.created', {
    from: format(dates[0]),
    to: format(dates[dates.length - 1]),
  });
});
const errorText = computed(() =>
  error.value === undefined ? '' : t(practiceErrorKey(error.value)),
);

async function undo(): Promise<void> {
  busy.value = true;
  error.value = undefined;
  try {
    await PracticePlanApi.deleteGeneratedPlan(props.result.planId);
    emit('undone');
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="plan-notice" role="status">
    <i class="pi pi-check-circle plan-notice__icon" aria-hidden="true" />
    <div class="plan-notice__text">
      <p>{{ text }}</p>
      <p v-if="errorText" class="plan-notice__error" role="alert">{{ errorText }}</p>
    </div>
    <Button
      v-if="undoable"
      :label="t('practice.common.actions.undo')"
      icon="pi pi-undo"
      size="small"
      text
      :loading="busy"
      @click="undo"
    />
    <Button
      icon="pi pi-times"
      size="small"
      text
      rounded
      severity="secondary"
      :aria-label="t('practice.common.actions.close')"
      :disabled="busy"
      @click="emit('dismiss')"
    />
  </div>
</template>

<style scoped>
.plan-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--color-success);
  border-radius: 12px;
  background: var(--color-success-opacity-12);
  color: rgb(var(--ui-ink));
}

.plan-notice__icon {
  color: var(--color-success);
}

.plan-notice__text {
  flex: 1 1 14rem;
  min-width: 0;
  font-size: 0.88rem;
}

.plan-notice__text p {
  margin: 0;
}

.plan-notice__error {
  color: var(--color-danger);
}
</style>
