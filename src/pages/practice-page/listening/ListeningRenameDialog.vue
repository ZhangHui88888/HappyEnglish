<script setup lang="ts">
/** Renames a listening material; open while `material` is set. */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import ListeningFormDialog from './ListeningFormDialog.vue';
import ListeningTitleField from './ListeningTitleField.vue';
import { titleProblem } from './listening-validation';
import { useDialogSubmit } from './useDialogSubmit';

const props = defineProps<{ material: ListeningMaterialSummary | null }>();

const emit = defineEmits<{ close: []; renamed: [material: ListeningMaterialSummary] }>();

const { t } = useI18n();
const { saving, error, attempted, submit, reset, clearError } = useDialogSubmit();
const title = ref('');
const visible = computed(() => props.material !== null);

// Filled when the dialog opens for a material; left alone while it closes (it fades out).
watch(
  () => props.material,
  (material) => {
    if (!material) return;
    title.value = material.title;
    reset();
  },
  { immediate: true },
);

const save = (): Promise<void> =>
  submit(props.material !== null && !titleProblem(title.value), async () => {
    if (!props.material) return;
    const { material } = await PracticeListeningApi.renameMaterial(
      props.material.id,
      title.value.trim(),
    );
    emit('renamed', material);
  });

const changeVisible = (value: boolean): void => {
  if (!value) emit('close');
};
</script>

<template>
  <ListeningFormDialog
    :visible="visible"
    :header="t('practice.listening.renameDialog.title')"
    :submit-label="t('practice.common.actions.save')"
    :saving="saving"
    :error="error"
    @update:visible="changeVisible"
    @submit="save"
    @clear-error="clearError"
  >
    <ListeningTitleField v-model="title" :show-error="attempted" />
  </ListeningFormDialog>
</template>
