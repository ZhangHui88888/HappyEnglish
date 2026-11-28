<script setup lang="ts">
import { computed } from 'vue';
import Button from 'primevue/button';
import ProgressBar from 'primevue/progressbar';
import type { BulkTranslationJob } from 'src/composables/book-details/useBulkChapterTranslation';

const props = defineProps<{
  job: BulkTranslationJob;
  progressPercent: number;
  finishedCount: number;
  completedCount: number;
  skippedCount: number;
  failedCount: number;
}>();

const emit = defineEmits<{
  pause: [];
  resume: [];
  cancel: [];
  retry: [];
  dismiss: [];
}>();

const currentChapter = computed(() =>
  props.job.chapters.find((item) => item.chapterId === props.job.currentChapterId),
);

const statusLabel = computed(() => {
  const labels = {
    running: '正在后台翻译',
    paused: '已暂停，可继续',
    completed: '批量翻译完成',
    completed_with_errors: '已完成，部分失败',
    cancelled: '任务已取消',
  } as const;
  return labels[props.job.status];
});

const statusIcon = computed(() =>
  props.job.status === 'running' ? 'pi-spin pi-spinner' : 'pi-sparkles',
);

const isFinished = computed(
  () =>
    props.job.status === 'completed' ||
    props.job.status === 'completed_with_errors' ||
    props.job.status === 'cancelled',
);

const currentMessage = computed(() => {
  if (currentChapter.value) return `当前：${currentChapter.value.title}`;
  if (props.job.status === 'paused') return '已保存进度，继续后从下一项开始';
  if (isFinished.value) {
    return `完成 ${props.completedCount} · 跳过 ${props.skippedCount} · 失败 ${props.failedCount}`;
  }
  return '';
});

type ActionName = 'pause' | 'resume' | 'cancel' | 'retry' | 'dismiss';
type ActionItem = {
  name: ActionName;
  icon: string;
  label: string;
  severity: 'secondary' | undefined;
};

const actionItems = computed<ActionItem[]>(() => {
  if (props.job.status === 'running') {
    return [
      { name: 'pause', icon: 'pi pi-pause', label: '暂停', severity: undefined },
      { name: 'cancel', icon: 'pi pi-times', label: '取消', severity: 'secondary' },
    ];
  }
  if (props.job.status === 'paused') {
    return [
      { name: 'resume', icon: 'pi pi-play', label: '继续', severity: undefined },
      { name: 'cancel', icon: 'pi pi-times', label: '取消', severity: 'secondary' },
    ];
  }
  const items: ActionItem[] = [];
  if (props.failedCount > 0) {
    items.push({ name: 'retry', icon: 'pi pi-refresh', label: '重试失败', severity: undefined });
  }
  items.push({ name: 'dismiss', icon: 'pi pi-check', label: '关闭', severity: 'secondary' });
  return items;
});

const runAction = (name: ActionName) => {
  switch (name) {
    case 'pause':
      emit('pause');
      break;
    case 'resume':
      emit('resume');
      break;
    case 'cancel':
      emit('cancel');
      break;
    case 'retry':
      emit('retry');
      break;
    case 'dismiss':
      emit('dismiss');
      break;
  }
};
</script>

<template>
  <section class="bulk-status" aria-live="polite">
    <div class="bulk-status__heading">
      <span class="bulk-status__icon">
        <i class="pi" :class="statusIcon" aria-hidden="true" />
      </span>
      <div class="bulk-status__title-wrap">
        <strong>{{ statusLabel }}</strong>
        <span>{{ finishedCount }} / {{ job.chapters.length }} 章</span>
      </div>
      <span class="bulk-status__percent">{{ progressPercent }}%</span>
    </div>

    <ProgressBar :value="progressPercent" :show-value="false" class="bulk-status__progress" />

    <p v-if="currentMessage" class="bulk-status__current" :title="currentMessage">
      {{ currentMessage }}
    </p>

    <div class="bulk-status__actions">
      <Button
        v-for="action in actionItems"
        :key="action.name"
        :icon="action.icon"
        :label="action.label"
        text
        :severity="action.severity"
        size="small"
        @click="runAction(action.name)"
      />
    </div>
  </section>
</template>

<style scoped>
.bulk-status {
  flex-shrink: 0;
  margin: 0.2rem 0.75rem 0.55rem;
  padding: 0.7rem 0.75rem 0.55rem;
  border: 1px solid var(--primary-opacity-22);
  border-radius: 9px;
  background: linear-gradient(135deg, var(--primary-opacity-10), var(--white-opacity-3));
}

.bulk-status__heading {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.bulk-status__icon {
  display: grid;
  place-items: center;
  width: 1.7rem;
  height: 1.7rem;
  border-radius: 50%;
  color: var(--tsukuyomi-300);
  background: var(--primary-opacity-14);
  flex-shrink: 0;
}

.bulk-status__title-wrap {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 0.08rem;
}

.bulk-status__title-wrap strong {
  color: var(--moon-opacity-92);
  font-size: 0.78rem;
}

.bulk-status__title-wrap span,
.bulk-status__percent {
  color: var(--moon-opacity-55);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.66rem;
}

.bulk-status__progress {
  height: 3px;
  margin-top: 0.55rem;
}

.bulk-status__current {
  margin: 0.5rem 0 0;
  overflow: hidden;
  color: var(--moon-opacity-62);
  font-size: 0.7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bulk-status__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.1rem;
  margin-top: 0.25rem;
}

.bulk-status__actions :deep(.p-button) {
  padding: 0.25rem 0.4rem;
  font-size: 0.68rem;
}
</style>
