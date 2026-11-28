<script setup lang="ts">
/** Inline outcome of an action on the listening pages (never a toast: it stays until dismissed). */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import type { ListeningTone } from 'src/composables/practice/listening/useListeningFormat';

const props = withDefaults(
  defineProps<{
    tone: ListeningTone;
    text: string;
    detail?: string | undefined;
    dismissible?: boolean | undefined;
  }>(),
  { detail: '', dismissible: true },
);

const emit = defineEmits<{ dismiss: [] }>();

const { t } = useI18n();

const ICONS: Record<Exclude<ListeningTone, 'busy'>, string> = {
  info: 'pi pi-info-circle',
  success: 'pi pi-check-circle',
  danger: 'pi pi-exclamation-triangle',
};

const icon = computed(() => (props.tone === 'busy' ? '' : ICONS[props.tone]));
const role = computed(() => (props.tone === 'danger' ? 'alert' : 'status'));
</script>

<template>
  <div class="listening-message" :class="`listening-message--${tone}`" :role="role">
    <ProgressSpinner
      v-if="tone === 'busy'"
      class="listening-message__spinner"
      stroke-width="5"
      animation-duration=".8s"
      aria-hidden="true"
    />
    <i v-else class="listening-message__icon" :class="icon" aria-hidden="true" />
    <div class="listening-message__body">
      <p class="listening-message__text">{{ text }}</p>
      <p v-if="detail" class="listening-message__detail">{{ detail }}</p>
      <div v-if="$slots.actions" class="listening-message__actions">
        <slot name="actions" />
      </div>
    </div>
    <Button
      v-if="dismissible"
      class="listening-message__dismiss"
      icon="pi pi-times"
      text
      rounded
      size="small"
      severity="secondary"
      :aria-label="t('practice.listening.actions.dismiss')"
      @click="emit('dismiss')"
    />
  </div>
</template>

<style scoped>
.listening-message {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
}

.listening-message--success {
  border-color: var(--color-success);
  background: var(--color-success-opacity-12);
}

.listening-message--danger {
  border-color: var(--color-danger);
  background: var(--color-danger-opacity-15);
}

.listening-message--info,
.listening-message--busy {
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.listening-message__icon {
  margin-top: 0.15rem;
  font-size: 1.05rem;
}

.listening-message--success .listening-message__icon {
  color: var(--color-success);
}

.listening-message--danger .listening-message__icon {
  color: var(--color-danger);
}

.listening-message--info .listening-message__icon {
  color: var(--ui-accent);
}

.listening-message__spinner {
  flex: 0 0 auto;
  width: 1.15rem;
  height: 1.15rem;
  margin-top: 0.1rem;
}

.listening-message__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.listening-message__text,
.listening-message__detail {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.listening-message__detail {
  color: var(--ui-muted);
}

.listening-message__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.listening-message__dismiss {
  flex: 0 0 auto;
  margin: -0.35rem -0.35rem 0 0;
}

/* The message text already says that something is running; the spinner may stand still. */
@media (prefers-reduced-motion: reduce) {
  .listening-message__spinner :deep(*) {
    animation: none;
  }
}
</style>
