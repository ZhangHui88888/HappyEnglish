<script setup lang="ts">
/** One figure of a typing readout: a big value (or the default slot) over its label. */
withDefaults(defineProps<{ label: string; value?: string | undefined }>(), { value: '' });
</script>

<template>
  <div class="typing-stat">
    <span class="typing-stat__value">
      <slot>{{ value }}</slot>
    </span>
    <span class="typing-stat__label">{{ label }}</span>
  </div>
</template>

<style scoped>
.typing-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  min-width: 0;
  padding: 0.55rem 0.5rem;
  border-radius: 10px;
  background: var(--white-opacity-4);
  text-align: center;
}

.typing-stat__value {
  display: flex;
  align-items: center;
  min-height: 1.6rem;
  font-size: 1.35rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.typing-stat__label {
  max-width: 100%;
  overflow: hidden;
  color: var(--ui-muted);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
