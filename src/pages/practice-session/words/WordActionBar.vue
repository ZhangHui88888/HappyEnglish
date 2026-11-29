<script setup lang="ts">
/**
 * The buttons of the word actions that also have shortcuts (SPEC 6.11: every action has a
 * visible button): previous word, don't know / next, mark known, save, example and IPA toggles.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import WordIconButtons, { type IconButtonItem } from './WordIconButtons.vue';

export type WordBarAction = 'previous' | 'skip' | 'known' | 'favorite' | 'example' | 'phonetic';

const props = defineProps<{
  answering: boolean;
  hasPrevious: boolean;
  previousOpen: boolean;
  favorite: boolean;
  showExample: boolean;
  showPhonetic: boolean;
}>();
const emit = defineEmits<{ action: [action: WordBarAction] }>();

const { t } = useI18n();

const ACTIONS: readonly WordBarAction[] = [
  'previous',
  'skip',
  'known',
  'favorite',
  'example',
  'phonetic',
];

const items = computed<IconButtonItem[]>(() => [
  {
    id: 'previous',
    icon: 'pi pi-history',
    label: t('practice.session.actions.previous'),
    pressed: props.previousOpen,
    disabled: !props.hasPrevious,
  },
  {
    id: 'skip',
    icon: props.answering ? 'pi pi-question-circle' : 'pi pi-arrow-down',
    label: t(
      props.answering ? 'practice.session.actions.dontKnow' : 'practice.common.actions.next',
    ),
    // The step is hidden while the previous word is shown: its actions are off.
    disabled: props.previousOpen,
  },
  {
    id: 'known',
    icon: 'pi pi-check-circle',
    label: t('practice.common.wordCard.markKnown'),
    disabled: props.previousOpen,
  },
  {
    id: 'favorite',
    icon: props.favorite ? 'pi pi-star-fill' : 'pi pi-star',
    label: t(
      props.favorite ? 'practice.common.wordCard.saved' : 'practice.common.wordCard.saveWord',
    ),
    pressed: props.favorite,
    disabled: props.previousOpen,
  },
  {
    id: 'example',
    icon: 'pi pi-align-left',
    label: t('practice.session.actions.toggleExample'),
    pressed: props.showExample,
  },
  {
    id: 'phonetic',
    icon: 'pi pi-language',
    label: t('practice.session.actions.togglePhonetic'),
    pressed: props.showPhonetic,
  },
]);

function press(id: string): void {
  const action = ACTIONS.find((known) => known === id);
  if (action) emit('action', action);
}
</script>

<template>
  <nav class="word-action-bar" :aria-label="t('practice.session.actions.bar')">
    <WordIconButtons :items="items" @press="press" />
  </nav>
</template>

<style scoped>
.word-action-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.25rem 0.75rem;
}
</style>
