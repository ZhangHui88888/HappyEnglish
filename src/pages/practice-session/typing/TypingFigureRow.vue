<script setup lang="ts">
/** Responsive row of `TypingStatTile`s (live readout, game HUD, result screen). */
</script>

<template>
  <div class="typing-figure-row">
    <slot />
  </div>
</template>

<style scoped>
.typing-figure-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
  gap: 0.5rem;
}
</style>
