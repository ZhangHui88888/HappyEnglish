<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Button from 'primevue/button';
import InputNumber from 'primevue/inputnumber';
import MultiSelect from 'primevue/multiselect';
import RadioButton from 'primevue/radiobutton';
import AdaptiveDialog from 'src/components/layout/AdaptiveDialog.vue';
import type { Chapter, Novel } from 'src/models/novel';
import {
  resolveBulkTranslationChapterIds,
  type BulkTranslationScope,
} from 'src/utils/bulk-translation';

interface ChapterOption {
  value: string;
  label: string;
  volumeId: string;
}

const props = defineProps<{
  visible: boolean;
  book: Novel | null;
  selectedChapterId: string | null;
  activeJob?: boolean;
}>();

const emit = defineEmits<{
  (event: 'update:visible', value: boolean): void;
  (event: 'start', chapterIds: string[]): void;
}>();

const scope = ref<BulkTranslationScope>('next');
const nextChapterCount = ref(10);
const selectedChapterIds = ref<string[]>([]);

const titleText = (title: Chapter['title']): string =>
  typeof title === 'string' ? title : title.original;

const chapterOptions = computed<ChapterOption[]>(() => {
  const options: ChapterOption[] = [];
  for (const volume of props.book?.volumes ?? []) {
    const volumeTitle = typeof volume.title === 'string' ? volume.title : volume.title.original;
    for (const chapter of volume.chapters ?? []) {
      options.push({
        value: chapter.id,
        label: `${volumeTitle} · ${titleText(chapter.title)}`,
        volumeId: volume.id,
      });
    }
  }
  return options;
});

const targetChapterIds = computed<string[]>(() =>
  resolveBulkTranslationChapterIds(chapterOptions.value, {
    scope: scope.value,
    selectedChapterId: props.selectedChapterId,
    nextChapterCount: nextChapterCount.value,
    selectedChapterIds: selectedChapterIds.value,
  }),
);

const startLabel = computed(() =>
  targetChapterIds.value.length > 0
    ? `开始翻译 ${targetChapterIds.value.length} 章`
    : '请选择章节',
);

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return;
    scope.value = 'next';
    nextChapterCount.value = 10;
    selectedChapterIds.value = [];
  },
);

const close = () => emit('update:visible', false);
const start = () => {
  if (targetChapterIds.value.length === 0 || props.activeJob) return;
  emit('start', targetChapterIds.value);
};
</script>

<template>
  <AdaptiveDialog
    :visible="visible"
    header="批量翻译"
    eyebrow="BACKGROUND TRANSLATION"
    desktop-width="36rem"
    sheet-min-height="auto"
    @update:visible="(value) => emit('update:visible', value)"
  >
    <div class="bulk-dialog">
      <p class="bulk-dialog__intro">
        任务会按章节顺序在后台执行，只翻译尚未完成的段落；已经完成的章节会自动跳过。
      </p>

      <div v-if="activeJob" class="bulk-dialog__notice">
        <i class="pi pi-info-circle" aria-hidden="true" />
        当前已有未结束的批量翻译任务，请先在目录中继续或取消它。
      </div>

      <div class="bulk-dialog__scopes" role="radiogroup" aria-label="翻译范围">
        <label class="bulk-dialog__scope">
          <RadioButton v-model="scope" input-id="bulk-next" value="next" />
          <span>
            <strong>从当前章起</strong>
            <small>适合边读边提前准备后续章节</small>
          </span>
        </label>
        <div v-if="scope === 'next'" class="bulk-dialog__inline-field">
          <InputNumber
            v-model="nextChapterCount"
            :min="1"
            :max="200"
            show-buttons
            button-layout="horizontal"
            suffix=" 章"
          />
        </div>

        <label class="bulk-dialog__scope">
          <RadioButton v-model="scope" input-id="bulk-volume" value="volume" />
          <span>
            <strong>当前卷</strong>
            <small>翻译当前章节所在卷的全部未译内容</small>
          </span>
        </label>

        <label class="bulk-dialog__scope">
          <RadioButton v-model="scope" input-id="bulk-selected" value="selected" />
          <span>
            <strong>选择章节</strong>
            <small>搜索并自由组合需要翻译的章节</small>
          </span>
        </label>
        <MultiSelect
          v-if="scope === 'selected'"
          v-model="selectedChapterIds"
          :options="chapterOptions"
          option-label="label"
          option-value="value"
          filter
          :max-selected-labels="3"
          selected-items-label="已选择 {0} 章"
          placeholder="搜索或选择章节"
          class="w-full"
          :virtual-scroller-options="{ itemSize: 44 }"
        />

        <label class="bulk-dialog__scope">
          <RadioButton v-model="scope" input-id="bulk-all" value="all" />
          <span>
            <strong>翻译全本</strong>
            <small>章节较多时耗时和模型费用可能较高</small>
          </span>
        </label>
      </div>

      <div class="bulk-dialog__summary">
        <span>将处理</span>
        <strong>{{ targetChapterIds.length }}</strong>
        <span>章</span>
        <span class="bulk-dialog__summary-note">串行执行 · 分块保存 · 支持暂停续跑</span>
      </div>
    </div>

    <template #footer>
      <Button label="取消" class="p-button-text" @click="close" />
      <Button
        icon="pi pi-sparkles"
        :label="startLabel"
        :disabled="targetChapterIds.length === 0 || activeJob"
        @click="start"
      />
    </template>
  </AdaptiveDialog>
</template>

<style scoped>
.bulk-dialog {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.bulk-dialog__intro {
  margin: 0;
  color: var(--moon-opacity-70);
  font-size: 0.86rem;
  line-height: 1.6;
}

.bulk-dialog__notice {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--primary-opacity-25);
  border-radius: 8px;
  color: var(--moon-opacity-85);
  background: var(--primary-opacity-8);
  font-size: 0.8rem;
  line-height: 1.5;
}

.bulk-dialog__scopes {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.bulk-dialog__scope {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  padding: 0.75rem;
  border: 1px solid var(--white-opacity-8);
  border-radius: 9px;
  background: var(--white-opacity-2);
  cursor: pointer;
}

.bulk-dialog__scope > span {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.bulk-dialog__scope strong {
  color: var(--moon-opacity-95);
  font-size: 0.88rem;
}

.bulk-dialog__scope small {
  color: var(--moon-opacity-55);
  line-height: 1.35;
}

.bulk-dialog__inline-field {
  padding-left: 2.7rem;
}

.bulk-dialog__summary {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  padding: 0.75rem 0.85rem;
  border-radius: 8px;
  background: var(--white-opacity-4);
  color: var(--moon-opacity-70);
  font-size: 0.82rem;
}

.bulk-dialog__summary strong {
  color: var(--tsukuyomi-300);
  font-family: 'JetBrains Mono', monospace;
  font-size: 1rem;
}

.bulk-dialog__summary-note {
  margin-left: auto;
  color: var(--moon-opacity-45);
  font-size: 0.72rem;
}

@media (max-width: 640px) {
  .bulk-dialog__summary {
    flex-wrap: wrap;
  }

  .bulk-dialog__summary-note {
    width: 100%;
    margin-left: 0;
  }
}
</style>
