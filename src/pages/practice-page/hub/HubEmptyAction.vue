<script setup lang="ts">
/** A card with nothing to show yet: what is missing and the one action that changes it. */
import Button from 'primevue/button';

defineProps<{ icon: string; text: string; actionLabel: string }>();
const emit = defineEmits<{ action: [] }>();
</script>

<template>
  <div class="hub-empty">
    <i class="hub-empty__icon" :class="icon" aria-hidden="true" />
    <p class="hub-empty__text">{{ text }}</p>
    <Button
      size="small"
      icon="pi pi-arrow-right"
      icon-pos="right"
      :label="actionLabel"
      @click="emit('action')"
    />
  </div>
</template>

<style scoped>
.hub-empty {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  padding: 1.25rem 1rem;
  text-align: center;
  border: 1px dashed var(--ui-border);
  border-radius: 12px;
}

.hub-empty__icon {
  color: var(--ui-accent);
  font-size: 1.4rem;
}

.hub-empty__text {
  max-width: 28rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.86rem;
  line-height: 1.5;
}
</style>
