<script setup lang="ts">
/** One sentence of the sentence mistakes panel: the sentence, where it is from and how it went. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Checkbox from 'primevue/checkbox';
import type { SentenceErrorItem } from 'src/models/practice-listening';
import { useListeningFormat } from 'src/composables/practice/listening/useListeningFormat';

const props = defineProps<{ item: SentenceErrorItem; selected: boolean }>();

const emit = defineEmits<{ toggle: [] }>();

const { t } = useI18n();
const { percent, date } = useListeningFormat();
const checkboxId = useId();

const selectLabel = computed(() =>
  t('practice.listening.mistakes.selectSentence', {
    ordinal: props.item.ordinal,
    material: props.item.materialTitle,
  }),
);
const day = computed(() => {
  const value = props.item.dictatedDate ?? props.item.dictatedAt;
  return value ? date(value) : '';
});
const input = computed(() =>
  props.item.lastInput
    ? t('practice.listening.mistakes.lastInput', { input: props.item.lastInput })
    : t('practice.listening.mistakes.emptyInput'),
);
const accuracy = computed(() =>
  t('practice.listening.mistakes.lastAccuracy', { value: percent(props.item.dictationLast ?? 0) }),
);
</script>

<template>
  <li class="sentence-mistake" :class="{ 'is-selected': selected }">
    <Checkbox
      :input-id="checkboxId"
      :model-value="selected"
      binary
      :aria-label="selectLabel"
      @update:model-value="emit('toggle')"
    />
    <div class="sentence-mistake__body">
      <label class="sentence-mistake__sentence" :for="checkboxId" lang="en">
        {{ item.textEn }}
      </label>
      <p class="sentence-mistake__input">{{ input }}</p>
      <p class="sentence-mistake__meta">
        <span>{{ item.materialTitle }}</span>
        <span v-if="day">{{ day }}</span>
      </p>
    </div>
    <span class="sentence-mistake__accuracy">{{ accuracy }}</span>
  </li>
</template>

<style scoped>
.sentence-mistake {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
}

.sentence-mistake.is-selected {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.sentence-mistake__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
}

.sentence-mistake__sentence {
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.sentence-mistake__input,
.sentence-mistake__meta {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}

.sentence-mistake__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.85rem;
}

.sentence-mistake__accuracy {
  flex: 0 0 auto;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: var(--color-warning-opacity-12);
  color: rgb(var(--ui-ink));
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

@media (max-width: 480px) {
  .sentence-mistake {
    flex-wrap: wrap;
  }

  .sentence-mistake__accuracy {
    margin-left: 2rem;
  }
}
</style>
