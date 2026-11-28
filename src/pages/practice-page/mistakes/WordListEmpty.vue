<script setup lang="ts">
/** Empty word list: an icon, why it is empty, and what to do (default slot). */
defineProps<{
  /** PrimeIcons class without the `pi` prefix class, e.g. `pi-bookmark`. */
  icon: string;
  text: string;
}>();
</script>

<template>
  <div class="word-list-empty" role="status">
    <i class="pi word-list-empty__icon" :class="icon" aria-hidden="true" />
    <p class="word-list-empty__text">{{ text }}</p>
    <div v-if="$slots.default" class="word-list-empty__actions"><slot /></div>
  </div>
</template>

<style scoped>
.word-list-empty {
  display: grid;
  justify-items: center;
  row-gap: 0.65rem;
  padding: 2.25rem 1rem 2rem;
  border-radius: 12px;
  background: var(--ui-panel);
  color: var(--ui-muted);
  text-align: center;
}

.word-list-empty__icon {
  color: var(--ui-accent);
  font-size: 1.6rem;
}

.word-list-empty__text {
  max-width: 30rem;
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.55;
}
</style>
