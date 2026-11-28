<script setup lang="ts">
/** Head of the reading word list: title, how many words it holds, and how many are known. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ total: number; mastered: number }>();

const { t, locale } = useI18n();

const figures = computed(() => {
  const format = new Intl.NumberFormat(locale.value);
  const percent = props.total > 0 ? Math.round((props.mastered / props.total) * 100) : 0;
  return {
    total: format.format(props.total),
    learning: format.format(props.total - props.mastered),
    mastered: format.format(props.mastered),
    percent: t('practice.common.units.percent', { count: percent }),
  };
});
</script>

<template>
  <div class="vocabulary-summary">
    <header class="vocabulary-summary__heading">
      <div>
        <span class="vocabulary-summary__eyebrow">{{ t('practice.vocabulary.title') }}</span>
        <h1 class="vocabulary-summary__title">{{ t('practice.vocabulary.page.heading') }}</h1>
        <p class="vocabulary-summary__intro">{{ t('practice.vocabulary.page.intro') }}</p>
      </div>
      <div class="vocabulary-summary__total">
        <strong>{{ figures.total }}</strong>
        <span>{{ t('practice.vocabulary.page.totalLabel') }}</span>
      </div>
    </header>
    <section
      class="vocabulary-summary__overview"
      :aria-label="t('practice.vocabulary.page.overview.label')"
    >
      <div class="vocabulary-summary__figure">
        <i class="pi pi-book" aria-hidden="true" />
        <span>{{ t('practice.vocabulary.page.overview.learning') }}</span>
        <strong>{{ figures.learning }}</strong>
      </div>
      <div class="vocabulary-summary__figure">
        <i class="pi pi-check-circle" aria-hidden="true" />
        <span>{{ t('practice.vocabulary.page.overview.mastered') }}</span>
        <strong>{{ figures.mastered }}</strong>
      </div>
      <div class="vocabulary-summary__progress">
        <span class="vocabulary-summary__progress-title">
          {{ t('practice.vocabulary.page.overview.progress') }} <b>{{ figures.percent }}</b>
        </span>
        <progress
          :value="mastered"
          :max="total || 1"
          :aria-label="t('practice.vocabulary.page.overview.progressLabel')"
        />
        <small>{{ t('practice.vocabulary.page.overview.progressHint') }}</small>
      </div>
    </section>
  </div>
</template>

<style scoped>
.vocabulary-summary {
  display: grid;
  gap: 1.5rem;
}

.vocabulary-summary__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.vocabulary-summary__eyebrow {
  color: var(--ui-accent);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.vocabulary-summary__title {
  margin: 0.4rem 0 0.65rem;
  font-size: 2rem;
  line-height: 1.3;
}

.vocabulary-summary__intro {
  margin: 0;
  color: var(--ui-muted);
}

.vocabulary-summary__total {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  text-align: right;
}

.vocabulary-summary__total strong {
  font-size: 2rem;
  font-weight: 500;
}

.vocabulary-summary__total span {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.vocabulary-summary__overview {
  display: grid;
  grid-template-columns: 1fr 1fr 1.5fr;
  gap: 1.5rem;
  padding: 1.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 16px;
  background: var(--ui-panel);
}

.vocabulary-summary__figure,
.vocabulary-summary__progress {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

.vocabulary-summary__figure i {
  color: var(--ui-accent);
}

.vocabulary-summary__figure strong {
  flex-basis: 100%;
  font-size: 2rem;
  font-weight: 500;
  line-height: 1.3;
}

.vocabulary-summary__progress {
  padding-left: 1.5rem;
  border-left: 1px solid var(--ui-border);
}

.vocabulary-summary__progress-title {
  display: flex;
  justify-content: space-between;
  width: 100%;
}

.vocabulary-summary__progress-title b {
  color: var(--ui-accent);
}

.vocabulary-summary__progress progress {
  width: 100%;
  height: 6px;
  overflow: hidden;
  border: 0;
  border-radius: 10px;
  accent-color: var(--ui-accent);
}

.vocabulary-summary__progress progress::-webkit-progress-bar {
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.vocabulary-summary__progress progress::-webkit-progress-value {
  background: var(--ui-accent);
}

.vocabulary-summary__progress small {
  color: var(--ui-muted);
}

@media (max-width: 600px) {
  .vocabulary-summary__total {
    display: none;
  }

  .vocabulary-summary__overview {
    grid-template-columns: 1fr 1fr;
    padding: 1rem;
  }

  .vocabulary-summary__progress {
    grid-column: 1 / -1;
    padding: 1rem 0 0;
    border-top: 1px solid var(--ui-border);
    border-left: 0;
  }
}
</style>
