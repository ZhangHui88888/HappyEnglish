<script setup lang="ts">
/** Heading of one section of a practice view, with room for the section's actions. */
withDefaults(defineProps<{ title: string; subtitle?: string | undefined }>(), { subtitle: '' });
</script>

<template>
  <header class="practice-section-header">
    <div class="practice-section-header__copy">
      <h2 class="practice-section-header__title">{{ title }}</h2>
      <p v-if="subtitle" class="practice-section-header__subtitle">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="practice-section-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.practice-section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.practice-section-header__copy {
  flex: 1 1 12rem;
  min-width: 0;
}

.practice-section-header__title {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.4;
}

.practice-section-header__subtitle {
  margin: 0.2rem 0 0;
  color: var(--ui-muted);
  font-size: 0.82rem;
  line-height: 1.5;
}

.practice-section-header__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
</style>
