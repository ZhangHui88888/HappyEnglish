<script setup lang="ts">
/** The answer of one item: right or wrong, the written form, what was typed and what was said. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DrillResult } from 'src/services/practice/drills/drill-session';

const props = defineProps<{
  result: DrillResult;
  /** The last item of the run: the button finishes instead of moving on. */
  last: boolean;
}>();

const emit = defineEmits<{ next: [] }>();

/** Other accepted spellings shown under the answer (dates and times have many). */
const MAX_ALTERNATIVES = 4;

const { t } = useI18n();

const correct = computed(() => props.result.outcome === 'correct');
const status = computed(() =>
  correct.value
    ? { icon: 'pi pi-check', text: t('practice.common.labels.correct') }
    : { icon: 'pi pi-times', text: t('practice.common.labels.wrong') },
);
const given = computed(() => props.result.input || t('practice.drills.session.noAnswer'));
const alternatives = computed(() => {
  const { answer, accepted } = props.result.item;
  const others = accepted.filter((form) => form !== answer).slice(0, MAX_ALTERNATIVES);
  return others.length > 0
    ? t('practice.drills.session.alsoAccepted', { forms: others.join(' · ') })
    : '';
});
const nextLabel = computed(() =>
  props.last ? t('practice.common.actions.done') : t('practice.common.actions.next'),
);
</script>

<template>
  <section
    class="drill-reveal"
    :class="correct ? 'drill-reveal--correct' : 'drill-reveal--wrong'"
    role="status"
  >
    <p class="drill-reveal__status">
      <i :class="status.icon" aria-hidden="true" />
      <span>{{ status.text }}</span>
    </p>
    <dl class="drill-reveal__facts">
      <dt>{{ t('practice.common.labels.correctAnswer') }}</dt>
      <dd class="drill-reveal__answer" lang="en">{{ result.item.answer }}</dd>
      <template v-if="!correct">
        <dt>{{ t('practice.common.labels.yourAnswer') }}</dt>
        <dd class="drill-reveal__given" :lang="result.input ? 'en' : undefined">{{ given }}</dd>
      </template>
      <dt>{{ t('practice.drills.session.youHeard') }}</dt>
      <dd>
        <q class="drill-reveal__spoken" lang="en">{{ result.item.spoken }}</q>
      </dd>
    </dl>
    <p v-if="alternatives" class="drill-reveal__also">{{ alternatives }}</p>
    <Button
      class="drill-reveal__next"
      icon="pi pi-arrow-right"
      icon-pos="right"
      :label="nextLabel"
      @click="emit('next')"
    />
  </section>
</template>

<style scoped>
.drill-reveal {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: 100%;
  padding: 1rem 1.1rem;
  border: 1px solid var(--ui-border);
  border-left-width: 4px;
  border-radius: 14px;
  background: var(--ui-card);
  box-shadow: var(--ui-shadow);
}

.drill-reveal--correct {
  border-left-color: var(--color-success);
}

.drill-reveal--wrong {
  border-left-color: var(--color-danger);
}

.drill-reveal__status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-weight: 650;
}

.drill-reveal--correct .drill-reveal__status {
  color: var(--color-success);
}

.drill-reveal--wrong .drill-reveal__status {
  color: var(--color-danger);
}

.drill-reveal__facts {
  display: grid;
  grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
  gap: 0.45rem 1rem;
  align-items: baseline;
  margin: 0;
}

.drill-reveal__facts dt {
  color: var(--ui-muted);
  font-size: 0.82rem;
}

.drill-reveal__facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.drill-reveal__answer {
  font-size: 1.35rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.drill-reveal__given {
  color: var(--color-danger);
}

.drill-reveal__spoken {
  font-style: italic;
}

.drill-reveal__also {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.drill-reveal__next {
  align-self: flex-end;
}
</style>
