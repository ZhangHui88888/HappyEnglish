<script setup lang="ts">
/** The Chinese meaning of a word, one sense per line with its part of speech. */
import type { WordSense } from 'src/models/practice';

defineProps<{ senses: readonly WordSense[] }>();
</script>

<template>
  <ul class="word-sense-list">
    <li v-for="(sense, index) in senses" :key="index">
      <span v-if="sense.pos" class="word-sense-list__pos">{{ sense.pos }}</span>
      {{ sense.text }}
    </li>
  </ul>
</template>

<style scoped>
.word-sense-list {
  max-width: 36rem;
  margin: 0;
  padding: 0;
  color: rgb(var(--ui-ink) / 88%);
  font-size: calc(1rem * var(--word-scale, 1));
  line-height: 1.6;
  list-style: none;
}

.word-sense-list__pos {
  margin-right: 0.35rem;
  color: var(--ui-muted);
  font-style: italic;
}
</style>
