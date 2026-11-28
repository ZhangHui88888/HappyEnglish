<script setup lang="ts">
/** What a task links to: a word book with chapters (vocabulary) or a material (listening). */
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeChapterPicker from 'src/components/practice/PracticeChapterPicker.vue';
import PracticeMaterialPicker from 'src/components/practice/PracticeMaterialPicker.vue';
import type { WordChapterRef } from 'src/models/practice';
import type { PlanTaskType } from 'src/models/practice-plan';
import PlanFormField from './PlanFormField.vue';

// Optional models: `undefined` (nothing chosen) is a valid value, not a missing prop.
const bookId = defineModel<number | undefined>('bookId');
const chapters = defineModel<WordChapterRef[]>('chapters', { required: true });
const materialId = defineModel<number | undefined>('materialId');

defineProps<{ taskType: PlanTaskType; error: string }>();

const { t } = useI18n();
const fieldId = useId();
</script>

<template>
  <PlanFormField
    v-if="taskType === 'vocabulary'"
    :label="t('practice.plan.fields.chapters')"
    :input-id="`${fieldId}-chapters`"
    :error="error"
    group
  >
    <PracticeChapterPicker v-model:book-id="bookId" v-model:chapters="chapters" multiple />
  </PlanFormField>
  <PlanFormField
    v-else-if="taskType === 'listening'"
    :label="t('practice.plan.fields.material')"
    :input-id="`${fieldId}-material`"
  >
    <PracticeMaterialPicker v-model:material-id="materialId" :label-id="`${fieldId}-material`" />
  </PlanFormField>
</template>
