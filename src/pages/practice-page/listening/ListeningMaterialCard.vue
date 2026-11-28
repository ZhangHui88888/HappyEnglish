<script setup lang="ts">
/** One listening material: source, size, progress, last study day and what can be done with it. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import type { ListeningMaterialSummary, ListeningSource } from 'src/models/practice-listening';
import ListeningModeButtons from './ListeningModeButtons.vue';
import ListeningProgressBar from './ListeningProgressBar.vue';
import { useListeningFormat } from 'src/composables/practice/listening/useListeningFormat';

const props = defineProps<{ material: ListeningMaterialSummary }>();

const emit = defineEmits<{ rename: []; delete: [] }>();

const { t } = useI18n();
const { openListening } = usePracticeNavigation();
const { sourceLabel, sizeLabel, date } = useListeningFormat();

const SOURCE_ICONS: Record<ListeningSource, string> = {
  chapter: 'pi pi-book',
  custom: 'pi pi-file-edit',
  story: 'pi pi-sparkles',
};

const sourceIcon = computed(() => SOURCE_ICONS[props.material.sourceType]);
const source = computed(() => sourceLabel(props.material));
const size = computed(() => sizeLabel(props.material));
const studied = computed(() =>
  props.material.lastStudiedAt
    ? t('practice.listening.card.lastStudied', { date: date(props.material.lastStudiedAt) })
    : t('practice.listening.card.notStudied'),
);
/** Sentences rated fuzzy or lost: what the review run (`scope=review`) starts with. */
const weakCount = computed(() => props.material.progress.fuzzy + props.material.progress.lost);
const renameLabel = computed(() =>
  t('practice.listening.actions.rename', { title: props.material.title }),
);
const deleteLabel = computed(() =>
  t('practice.listening.actions.delete', { title: props.material.title }),
);

const reviewWeak = (): void => {
  openListening({ materialId: props.material.id, mode: 'marking', scope: 'review' });
};
</script>

<template>
  <article class="listening-card">
    <header class="listening-card__header">
      <i class="listening-card__icon" :class="sourceIcon" aria-hidden="true" />
      <div class="listening-card__heading">
        <h3 class="listening-card__title">{{ material.title }}</h3>
        <p class="listening-card__source">{{ source }}</p>
      </div>
      <div class="listening-card__tools">
        <Button
          v-tooltip.top="renameLabel"
          icon="pi pi-pencil"
          text
          rounded
          size="small"
          severity="secondary"
          :aria-label="renameLabel"
          @click="emit('rename')"
        />
        <Button
          v-tooltip.top="deleteLabel"
          icon="pi pi-trash"
          text
          rounded
          size="small"
          severity="danger"
          :aria-label="deleteLabel"
          @click="emit('delete')"
        />
      </div>
    </header>
    <p class="listening-card__meta">
      <span>{{ size }}</span>
      <span>{{ studied }}</span>
    </p>
    <ListeningProgressBar :progress="material.progress" :sentence-count="material.sentenceCount" />
    <footer class="listening-card__actions">
      <ListeningModeButtons :material="material" />
      <Button
        v-if="weakCount > 0"
        class="listening-card__review"
        size="small"
        icon="pi pi-replay"
        text
        :label="t('practice.listening.actions.reviewWeak', { count: weakCount })"
        @click="reviewWeak"
      />
    </footer>
  </article>
</template>

<style scoped>
.listening-card {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  height: 100%;
  padding: 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
}

.listening-card__header {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
}

.listening-card__icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 10px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
  font-size: 0.95rem;
}

.listening-card__heading {
  flex: 1 1 auto;
  min-width: 0;
}

.listening-card__title {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.listening-card__source {
  margin: 0.15rem 0 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}

.listening-card__tools {
  display: flex;
  flex: 0 0 auto;
  gap: 0.1rem;
  margin: -0.35rem -0.35rem 0 0;
}

.listening-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 1rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.listening-card__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
  margin-top: auto;
}

.listening-card__review {
  margin-left: -0.5rem;
}
</style>
