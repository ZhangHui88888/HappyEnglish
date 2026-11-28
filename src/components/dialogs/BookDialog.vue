<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { cloneDeep } from 'lodash';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import type { Novel } from 'src/models/novel';
import { useFormDialogCloseGuard } from 'src/composables/dialogs/useUnsavedChangesDialog';

const props = withDefaults(
  defineProps<{
    visible: boolean;
    book?: Novel | null;
    loading?: boolean;
  }>(),
  {
    book: null,
    loading: false,
  },
);

const emit = defineEmits<{
  'update:visible': [value: boolean];
  save: [data: Partial<Novel>];
  cancel: [];
}>();

const formData = ref<Partial<Novel>>({ title: '', author: '' });
const titleError = ref('');

const {
  initialFormSnapshot,
  showUnsavedCloseConfirm,
  requestCloseDialog,
  confirmDiscardAndClose,
  cancelDiscardAndKeepEditing,
  handleDialogVisibleChange,
} = useFormDialogCloseGuard<Partial<Novel>>({
  formData,
  visible: computed(() => props.visible),
  loading: computed(() => props.loading),
  emit,
});

function handleSave(): void {
  const title = formData.value.title?.trim();
  if (!title) {
    titleError.value = '书籍名称不能为空';
    return;
  }
  emit('save', {
    title,
    author: formData.value.author?.trim() || '',
  });
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) {
      titleError.value = '';
      initialFormSnapshot.value = null;
      return;
    }
    formData.value = {
      title: props.book?.title || '',
      author: props.book?.author || '',
    };
    titleError.value = '';
    initialFormSnapshot.value = cloneDeep(formData.value);
  },
  { immediate: true },
);
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    header="编辑书籍信息"
    eyebrow="BOOK"
    desktop-width="520px"
    sheet-min-height="auto"
    :closable="!loading && !showUnsavedCloseConfirm"
    :dismissable-mask="!showUnsavedCloseConfirm"
    :close-on-escape="!showUnsavedCloseConfirm"
    @update:visible="handleDialogVisibleChange"
  >
    <div class="space-y-5 py-2">
      <div class="space-y-2">
        <label for="edit-book-title" class="block text-sm font-medium text-moon/90">
          书籍名称 *
        </label>
        <InputText
          id="edit-book-title"
          v-model="formData.title"
          class="w-full"
          placeholder="输入书籍名称"
          :invalid="!!titleError"
          @input="titleError = ''"
          @keyup.enter="handleSave"
        />
        <small v-if="titleError" class="p-error block">{{ titleError }}</small>
      </div>

      <div class="space-y-2">
        <label for="edit-book-author" class="block text-sm font-medium text-moon/90">
          作者（选填）
        </label>
        <InputText
          id="edit-book-author"
          v-model="formData.author"
          class="w-full"
          placeholder="输入作者名称"
          @keyup.enter="handleSave"
        />
      </div>
    </div>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <Button
          label="取消"
          icon="pi pi-times"
          class="p-button-text"
          :disabled="loading"
          @click="requestCloseDialog"
        />
        <Button
          label="保存"
          icon="pi pi-check"
          class="p-button-primary"
          :loading="loading"
          :disabled="loading"
          @click="handleSave"
        />
      </div>
    </template>

    <AdaptiveDialog
      v-model:visible="showUnsavedCloseConfirm"
      header="放弃未保存修改？"
      desktop-width="460px"
      eyebrow="UNSAVED"
      sheet-min-height="auto"
    >
      <p class="text-moon/90">当前书籍名称或作者尚未保存。</p>
      <template #footer>
        <Button
          label="继续编辑"
          icon="pi pi-pencil"
          class="p-button-text"
          @click="cancelDiscardAndKeepEditing"
        />
        <Button
          label="放弃修改"
          icon="pi pi-times"
          class="p-button-danger"
          @click="confirmDiscardAndClose"
        />
      </template>
    </AdaptiveDialog>
  </AdaptiveDialog>
</template>
