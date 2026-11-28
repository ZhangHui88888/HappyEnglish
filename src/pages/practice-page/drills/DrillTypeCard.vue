<script setup lang="ts">
/** One drill: its name, what it trains, a sample item ("you hear … you write …") and Start. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DrillItem, DrillType } from 'src/services/practice/drills/drill-types';
import { DRILL_ICONS } from './drill-icons';

const props = defineProps<{ type: DrillType; example: DrillItem }>();

const emit = defineEmits<{ start: [] }>();

const { t } = useI18n();

const nameId = computed(() => `drill-type-${props.type}`);
const iconClass = computed(() => DRILL_ICONS[props.type]);
const name = computed(() => t(`practice.drills.types.${props.type}.name`));
/** Four cards have a Start button each: its accessible name says which drill it starts. */
const startName = computed(() => t('practice.drills.view.startType', { name: name.value }));
</script>

<template>
  <article class="drill-type-card" :aria-labelledby="nameId">
    <header class="drill-type-card__head">
      <span class="drill-type-card__icon" aria-hidden="true">
        <i class="pi" :class="iconClass" />
      </span>
      <h3 :id="nameId" class="drill-type-card__name">
        {{ name }}
      </h3>
    </header>
    <p class="drill-type-card__description">
      {{ t(`practice.drills.types.${type}.description`) }}
    </p>
    <dl class="drill-type-card__example">
      <dt class="drill-type-card__term">{{ t('practice.drills.view.youHear') }}</dt>
      <dd class="drill-type-card__value">
        <q class="drill-type-card__spoken" lang="en">{{ example.spoken }}</q>
      </dd>
      <dt class="drill-type-card__term">{{ t('practice.drills.view.youWrite') }}</dt>
      <dd class="drill-type-card__value drill-type-card__answer" lang="en">
        {{ example.answer }}
      </dd>
    </dl>
    <Button
      class="drill-type-card__start"
      icon="pi pi-play"
      :label="t('practice.common.actions.start')"
      :aria-label="startName"
      @click="emit('start')"
    />
  </article>
</template>

<style scoped>
.drill-type-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  padding: 1rem 1.1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  box-shadow: var(--ui-shadow);
}

.drill-type-card__head {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.drill-type-card__icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 10px;
  background: rgb(var(--ui-accent-rgb) / 15%);
  color: var(--ui-accent);
}

.drill-type-card__name {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.35;
}

.drill-type-card__description {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}

.drill-type-card__example {
  display: grid;
  grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
  gap: 0.35rem 0.75rem;
  align-items: baseline;
  margin: 0;
  padding: 0.65rem 0.75rem;
  border-radius: 10px;
  background: var(--white-opacity-4);
  font-size: 0.85rem;
}

.drill-type-card__term {
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.drill-type-card__value {
  margin: 0;
  overflow-wrap: anywhere;
}

.drill-type-card__spoken {
  font-style: italic;
}

.drill-type-card__answer {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.drill-type-card__start {
  align-self: flex-start;
  margin-top: auto;
}
</style>
