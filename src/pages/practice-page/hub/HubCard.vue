<script setup lang="ts">
/**
 * Frame of one study-hub card: icon, heading, optional header actions and the content. Every
 * card loads and fails inside its own frame, so one failure never blanks the hub.
 */
import { useId } from 'vue';

defineProps<{ title: string; icon: string }>();

const headingId = useId();
</script>

<template>
  <section class="hub-card" :aria-labelledby="headingId">
    <header class="hub-card__head">
      <span class="hub-card__icon" aria-hidden="true"><i :class="icon" /></span>
      <h2 :id="headingId" class="hub-card__title">{{ title }}</h2>
      <div v-if="$slots.aside" class="hub-card__aside">
        <slot name="aside" />
      </div>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.hub-card {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-width: 0;
  padding: 1rem 1.15rem 1.15rem;
  color: rgb(var(--ui-ink));
  background: var(--ui-card);
  border: 1px solid var(--ui-border);
  border-radius: 16px;
  box-shadow: var(--ui-shadow);
}

.hub-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.7rem;
  min-height: 2.25rem;
}

.hub-card__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.25rem;
  aspect-ratio: 1;
  color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
  border-radius: 0.75rem;
}

.hub-card__title {
  flex: 1 1 8rem;
  min-width: 0;
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.35;
}

.hub-card__aside {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.25rem 0.6rem;
  margin-left: auto;
}

@media (max-width: 420px) {
  .hub-card {
    padding: 0.9rem 0.95rem 1rem;
  }
}
</style>
