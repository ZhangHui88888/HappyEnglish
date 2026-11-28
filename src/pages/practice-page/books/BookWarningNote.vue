<script setup lang="ts">
/** Warning line inside the word book dialogs (e.g. "chapter history is reset"). */
defineProps<{ text: string }>();
</script>

<template>
  <p class="book-warning-note" role="note">
    <i class="pi pi-exclamation-triangle book-warning-note__icon" aria-hidden="true" />
    <span>{{ text }}</span>
  </p>
</template>

<style scoped>
.book-warning-note {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: var(--color-warning-opacity-12);
  color: rgb(var(--ui-ink));
  font-size: 0.84rem;
  line-height: 1.5;
}

.book-warning-note__icon {
  margin-top: 0.2rem;
  color: var(--color-warning-200);
}
</style>
