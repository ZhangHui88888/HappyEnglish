<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import type { Novel } from 'src/models/novel';
import {
  parseTxtBookFile,
  type ParsedTxtBook,
} from 'src/services/txt-book-import-service';

const props = withDefaults(
  defineProps<{
    visible: boolean;
    loading?: boolean;
  }>(),
  { loading: false },
);

const emit = defineEmits<{
  'update:visible': [value: boolean];
  save: [data: Partial<Novel>];
  cancel: [];
}>();

const fileInput = ref<HTMLInputElement | null>(null);
const selectedFile = ref<File | null>(null);
const parsedBook = ref<ParsedTxtBook | null>(null);
const title = ref('');
const author = ref('');
const errorMessage = ref('');
const isReading = ref(false);
const isDragging = ref(false);

const canImport = computed(
  () => !!parsedBook.value && !!title.value.trim() && !isReading.value && !props.loading,
);
const formattedCharacterCount = computed(() =>
  new Intl.NumberFormat('zh-CN').format(parsedBook.value?.characterCount || 0),
);

function resetForm(): void {
  selectedFile.value = null;
  parsedBook.value = null;
  title.value = '';
  author.value = '';
  errorMessage.value = '';
  isReading.value = false;
  isDragging.value = false;
  if (fileInput.value) fileInput.value.value = '';
}

async function loadFile(file: File): Promise<void> {
  isReading.value = true;
  errorMessage.value = '';
  try {
    const parsed = await parseTxtBookFile(file);
    selectedFile.value = file;
    parsedBook.value = parsed;
    title.value = parsed.title;
  } catch (error) {
    selectedFile.value = null;
    parsedBook.value = null;
    title.value = '';
    errorMessage.value = error instanceof Error ? error.message : 'TXT 文件读取失败';
  } finally {
    isReading.value = false;
  }
}

function openFilePicker(): void {
  fileInput.value?.click();
}

function handleFileSelect(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void loadFile(file);
  input.value = '';
}

function handleDrop(event: DragEvent): void {
  isDragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) void loadFile(file);
}

function closeDialog(): void {
  if (props.loading) return;
  emit('cancel');
  emit('update:visible', false);
}

function handleImport(): void {
  const parsed = parsedBook.value;
  const bookTitle = title.value.trim();
  if (!parsed || !bookTitle) return;
  emit('save', {
    title: bookTitle,
    ...(author.value.trim() ? { author: author.value.trim() } : {}),
    volumes: parsed.volumes,
  });
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) resetForm();
  },
);
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    header="导入 TXT 书籍"
    eyebrow="IMPORT"
    desktop-width="620px"
    sheet-min-height="auto"
    :closable="!loading"
    :dismissable-mask="!loading"
    :close-on-escape="!loading"
    @update:visible="(value) => (value ? emit('update:visible', true) : closeDialog())"
  >
    <div class="space-y-5 py-2">
      <button
        type="button"
        class="txt-dropzone"
        :class="{ 'txt-dropzone--active': isDragging }"
        @click="openFilePicker"
        @dragenter.prevent="isDragging = true"
        @dragover.prevent="isDragging = true"
        @dragleave.prevent="isDragging = false"
        @drop.prevent="handleDrop"
      >
        <i class="pi pi-file-arrow-up txt-dropzone-icon" aria-hidden="true" />
        <span class="txt-dropzone-title">
          {{ selectedFile ? selectedFile.name : '选择或拖入 TXT 小说' }}
        </span>
        <span class="txt-dropzone-description">
          {{ selectedFile ? '点击可重新选择文件' : '支持 UTF-8、UTF-16 和常见中文编码' }}
        </span>
      </button>
      <input
        ref="fileInput"
        type="file"
        accept=".txt,text/plain"
        class="hidden"
        @change="handleFileSelect"
      />

      <div v-if="isReading" class="txt-status">
        <i class="pi pi-spin pi-spinner" aria-hidden="true" />
        正在读取和识别章节…
      </div>
      <div v-else-if="errorMessage" class="txt-error" role="alert">
        <i class="pi pi-exclamation-circle" aria-hidden="true" />
        {{ errorMessage }}
      </div>
      <div v-else-if="parsedBook" class="txt-summary">
        <span>{{ parsedBook.chapterCount }} 章</span>
        <span>{{ parsedBook.paragraphCount }} 段</span>
        <span>{{ formattedCharacterCount }} 字</span>
      </div>

      <div class="space-y-2">
        <label for="txt-book-title" class="block text-sm font-medium text-moon/90">
          书籍名称 *
        </label>
        <InputText
          id="txt-book-title"
          v-model="title"
          class="w-full"
          placeholder="选择 TXT 后自动使用文件名"
          :disabled="!parsedBook"
        />
        <small class="text-moon/60 block">默认使用 TXT 文件名，导入前可以修改。</small>
      </div>

      <div class="space-y-2">
        <label for="txt-book-author" class="block text-sm font-medium text-moon/90">
          作者（选填）
        </label>
        <InputText
          id="txt-book-author"
          v-model="author"
          class="w-full"
          placeholder="输入作者名称"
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
          @click="closeDialog"
        />
        <Button
          label="导入书籍"
          icon="pi pi-check"
          class="p-button-primary"
          :loading="loading"
          :disabled="!canImport"
          @click="handleImport"
        />
      </div>
    </template>
  </AdaptiveDialog>
</template>

<style scoped>
.txt-dropzone {
  width: 100%;
  min-height: 168px;
  border: 1px dashed var(--moon-50-opacity-35);
  border-radius: 14px;
  background: rgb(15 17 20 / 0.35);
  color: var(--moon-50-opacity-90);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease;
}

.txt-dropzone:hover,
.txt-dropzone--active {
  border-color: var(--primary-400);
  background: var(--primary-opacity-10);
}

.txt-dropzone-icon {
  font-size: 2rem;
  color: var(--primary-300);
}

.txt-dropzone-title {
  font-size: 1rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.txt-dropzone-description,
.txt-status {
  color: var(--moon-50-opacity-60);
  font-size: 0.8125rem;
}

.txt-status,
.txt-error,
.txt-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 10px;
  padding: 10px 12px;
}

.txt-error {
  color: #fca5a5;
  background: rgb(239 68 68 / 0.1);
}

.txt-summary {
  color: var(--moon-50-opacity-80);
  background: rgb(247 244 236 / 0.05);
  justify-content: space-around;
}
</style>
