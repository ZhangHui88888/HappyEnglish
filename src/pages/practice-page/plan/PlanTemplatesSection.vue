<script setup lang="ts">
/** Common tasks (templates): add one to the selected day, or delete it. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import type { PlanTask } from 'src/models/practice-plan';
import { practiceErrorKey } from 'src/services/practice-error';
import { PLAN_TASK_ICONS, type PlanTemplateItem } from './plan-view-types';

defineProps<{ items: PlanTemplateItem[]; loading: boolean; error?: unknown }>();
const emit = defineEmits<{ retry: []; use: [task: PlanTask]; remove: [task: PlanTask] }>();

const { t } = useI18n();
</script>

<template>
  <section class="plan-templates">
    <PracticeSectionHeader
      :title="t('practice.plan.templates.title')"
      :subtitle="t('practice.plan.templates.subtitle')"
    />
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="items.length === 0"
      :empty-text="t('practice.plan.templates.empty')"
      @retry="emit('retry')"
    >
      <ul class="plan-templates__list">
        <li v-for="item in items" :key="item.task.id" class="plan-templates__item">
          <i
            class="plan-templates__icon"
            :class="PLAN_TASK_ICONS[item.task.taskType]"
            aria-hidden="true"
          />
          <div class="plan-templates__text">
            <span class="plan-templates__name">{{ item.task.title }}</span>
            <span class="plan-templates__meta">{{ item.description }}</span>
            <span v-if="item.error !== undefined" class="plan-templates__error" role="alert">
              {{ t(practiceErrorKey(item.error)) }}
            </span>
          </div>
          <div class="plan-templates__actions">
            <Button
              :label="t('practice.plan.actions.useTemplate')"
              icon="pi pi-plus"
              size="small"
              outlined
              :disabled="item.busy"
              @click="emit('use', item.task)"
            />
            <Button
              icon="pi pi-trash"
              text
              rounded
              severity="secondary"
              size="small"
              :aria-label="t('practice.plan.actions.deleteNamed', { title: item.task.title })"
              :loading="item.busy"
              @click="emit('remove', item.task)"
            />
          </div>
        </li>
      </ul>
    </PracticeAsyncState>
  </section>
</template>

<style scoped>
.plan-templates {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.plan-templates__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.plan-templates__item {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-panel);
}

.plan-templates__icon {
  color: var(--ui-accent);
}

.plan-templates__text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.plan-templates__name {
  color: rgb(var(--ui-ink));
  font-weight: 600;
  overflow-wrap: anywhere;
}

.plan-templates__meta {
  color: var(--ui-muted);
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}

.plan-templates__error {
  color: var(--color-danger);
  font-size: 0.8rem;
}

.plan-templates__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.15rem;
}
</style>
