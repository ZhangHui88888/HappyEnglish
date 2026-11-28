<script setup lang="ts">
/**
 * Loading, error and empty states of a practice view. The default slot is the content: it is
 * rendered only when nothing is loading, nothing failed and the result is not empty, so a
 * failed request can never look like an empty list.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import { practiceErrorKey } from 'src/services/practice-error';

// The content slot has no element of its own, so attributes go to the state block only.
defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    loading: boolean;
    /** Anything but `undefined` / `null` counts as a failure. */
    error?: unknown;
    empty?: boolean | undefined;
    /** Replaces the generic "nothing here yet" text. */
    emptyText?: string | undefined;
  }>(),
  { empty: false, emptyText: '' },
);

const emit = defineEmits<{ retry: [] }>();

defineSlots<{
  default(): unknown;
  /** Optional: what to do about the empty state (e.g. "clear search"), shown under its text. */
  'empty-action'?(): unknown;
}>();

const { t } = useI18n();

type AsyncState = 'loading' | 'error' | 'empty' | 'ready';

const state = computed<AsyncState>(() => {
  if (props.loading) return 'loading';
  if (props.error !== undefined && props.error !== null) return 'error';
  return props.empty ? 'empty' : 'ready';
});

const message = computed(() => {
  if (state.value === 'loading') return t('practice.common.states.loading');
  if (state.value === 'error') return t(practiceErrorKey(props.error));
  return props.emptyText || t('practice.common.states.empty');
});
</script>

<template>
  <slot v-if="state === 'ready'" />
  <div
    v-else
    v-bind="$attrs"
    class="practice-async-state"
    :class="`practice-async-state--${state}`"
    :role="state === 'error' ? 'alert' : 'status'"
  >
    <ProgressSpinner
      v-if="state === 'loading'"
      style="width: 42px; height: 42px"
      stroke-width="3"
      animation-duration=".8s"
      aria-hidden="true"
    />
    <i
      v-else
      class="pi practice-async-state__icon"
      :class="state === 'error' ? 'pi-exclamation-triangle' : 'pi-inbox'"
      aria-hidden="true"
    />
    <p class="practice-async-state__text">{{ message }}</p>
    <Button
      v-if="state === 'error'"
      size="small"
      icon="pi pi-refresh"
      :label="t('practice.common.actions.retry')"
      @click="emit('retry')"
    />
    <slot v-else-if="state === 'empty'" name="empty-action" />
  </div>
</template>

<style scoped>
.practice-async-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 2.5rem 1.25rem;
  color: var(--ui-muted);
  text-align: center;
}

.practice-async-state__icon {
  font-size: 1.5rem;
}

.practice-async-state--error .practice-async-state__icon {
  color: var(--color-danger);
}

.practice-async-state__text {
  max-width: 32rem;
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.5;
}
</style>
