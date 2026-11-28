<script setup lang="ts">
/**
 * One practice area: a link covering the whole tile, with the size of its list when known. The
 * optional second link sits on top of the tile without being nested in the first one.
 */
import { RouterLink } from 'vue-router';
import type { HubTile } from './hub-entries';

defineProps<{ tile: HubTile }>();
</script>

<template>
  <li class="hub-tile" :class="{ 'hub-tile--extra': tile.extra }" :data-entry="tile.key">
    <RouterLink :to="tile.to" class="hub-tile__link">
      <i class="hub-tile__icon" :class="tile.icon" aria-hidden="true" />
      <span class="hub-tile__label">{{ tile.label }}</span>
      <span v-if="tile.counts.length > 0" class="hub-tile__count">
        <span v-for="figure in tile.counts" :key="figure">{{ figure }}</span>
      </span>
      <span class="hub-tile__text">{{ tile.description }}</span>
    </RouterLink>
    <RouterLink v-if="tile.extra" :to="tile.extra.to" class="hub-tile__extra">
      {{ tile.extra.label }}
    </RouterLink>
  </li>
</template>

<style scoped>
.hub-tile {
  display: grid;
  min-width: 0;
}

/* Icon and name share the first row; count and description get the tile's full width. */
.hub-tile__link {
  display: grid;
  grid-area: 1 / 1;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas:
    'icon label'
    'count count'
    'text text';
  align-content: start;
  align-items: center;
  column-gap: 0.55rem;
  row-gap: 0.2rem;
  height: 100%;
  padding: 0.75rem 0.85rem 0.8rem;
  color: rgb(var(--ui-ink));
  text-decoration: none;
  background: var(--white-opacity-3);
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}

.hub-tile--extra .hub-tile__link {
  padding-bottom: 2.3rem;
}

.hub-tile__link:hover {
  background: var(--white-opacity-8);
  border-color: var(--ui-accent);
}

.hub-tile__link:focus-visible,
.hub-tile__extra:focus-visible {
  outline-offset: 2px;
}

.hub-tile__icon {
  grid-area: icon;
  color: var(--ui-accent);
  font-size: 1rem;
}

.hub-tile__label {
  grid-area: label;
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

/* Several figures wrap between each other, never inside one. */
.hub-tile__count {
  display: flex;
  flex-wrap: wrap;
  grid-area: count;
  gap: 0 0.75rem;
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.hub-tile__count > span {
  white-space: nowrap;
}

.hub-tile__text {
  grid-area: text;
  color: var(--ui-muted);
  font-size: 0.76rem;
  line-height: 1.4;
}

.hub-tile__extra {
  z-index: 1;
  grid-area: 1 / 1;
  align-self: end;
  justify-self: start;
  margin: 0 0.75rem 0.75rem;
  padding: 0.1rem 0.55rem;
  color: rgb(var(--ui-ink));
  font-size: 0.76rem;
  text-decoration: none;
  background: rgb(var(--ui-accent-rgb) / 15%);
  border-radius: 999px;
}

.hub-tile__extra:hover {
  text-decoration: underline;
}

@media (prefers-reduced-motion: reduce) {
  .hub-tile__link {
    transition: none;
  }
}
</style>
