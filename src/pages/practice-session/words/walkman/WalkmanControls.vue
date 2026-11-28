<script setup lang="ts">
/**
 * The walkman's buttons (every shortcut action also has one, for touch devices): previous,
 * play / pause, next and save. Tooltips name the keyboard shortcut currently bound.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { practiceErrorKey } from 'src/services/practice-error';
import { useShortcutHint } from '../../shared/settings/shortcut-labels';

const props = defineProps<{
  running: boolean;
  favorite: boolean;
  saving: boolean;
  /** Why the last save failed; `null` when it did not. */
  favoriteError: unknown;
}>();

const emit = defineEmits<{ previous: []; toggle: []; next: []; favorite: [] }>();

const { t } = useI18n();
const hint = useShortcutHint();

const labels = computed(() => ({
  previous: t('practice.common.actions.previous'),
  toggle: t(props.running ? 'practice.common.actions.pause' : 'practice.common.actions.play'),
  next: t('practice.common.actions.next'),
  favorite: t(
    props.favorite ? 'practice.common.wordCard.saved' : 'practice.common.wordCard.saveWord',
  ),
}));

const errorText = computed(() =>
  props.favoriteError === null || props.favoriteError === undefined
    ? ''
    : t(practiceErrorKey(props.favoriteError)),
);
</script>

<template>
  <div class="walkman-controls">
    <div class="walkman-controls__row">
      <Button
        v-tooltip.top="hint('walkman.previous', labels.previous)"
        class="walkman-controls__previous"
        icon="pi pi-step-backward"
        severity="secondary"
        text
        rounded
        :aria-label="labels.previous"
        @click="emit('previous')"
      />
      <Button
        v-tooltip.top="hint('walkman.pause', labels.toggle)"
        class="walkman-controls__toggle"
        :icon="running ? 'pi pi-pause' : 'pi pi-play'"
        rounded
        size="large"
        :aria-label="labels.toggle"
        @click="emit('toggle')"
      />
      <Button
        v-tooltip.top="hint('walkman.next', labels.next)"
        class="walkman-controls__next"
        icon="pi pi-step-forward"
        severity="secondary"
        text
        rounded
        :aria-label="labels.next"
        @click="emit('next')"
      />
      <Button
        v-tooltip.top="hint('walkman.favorite', labels.favorite)"
        class="walkman-controls__favorite"
        :icon="favorite ? 'pi pi-star-fill' : 'pi pi-star'"
        severity="secondary"
        text
        rounded
        :loading="saving"
        :aria-label="labels.favorite"
        :aria-pressed="favorite"
        @click="emit('favorite')"
      />
    </div>
    <p v-if="errorText" class="walkman-controls__error" role="alert">{{ errorText }}</p>
  </div>
</template>

<style scoped>
.walkman-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.walkman-controls__row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
}

/* Scoped under the row so it outranks PrimeVue's icon-only button size, injected later. */
.walkman-controls__row .walkman-controls__toggle {
  width: 3.5rem;
  height: 3.5rem;
}

.walkman-controls__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.85rem;
  text-align: center;
}
</style>
