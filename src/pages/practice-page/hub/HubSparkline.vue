<script setup lang="ts">
/** A small trend line (oldest value first) with an accessible title that names every value. */
import { computed, useId } from 'vue';
import { SPARKLINE_VIEW_BOX, SPARKLINE_WIDTH, sparkline } from './hub-sparkline';

const props = defineProps<{ values: number[]; label: string }>();

const titleId = useId();
const shape = computed(() => sparkline(props.values));
</script>

<template>
  <svg
    class="hub-sparkline"
    :viewBox="SPARKLINE_VIEW_BOX"
    role="img"
    :aria-labelledby="titleId"
    focusable="false"
  >
    <title :id="titleId">{{ label }}</title>
    <line
      class="hub-sparkline__base"
      x1="0"
      :x2="SPARKLINE_WIDTH"
      :y1="shape.baseline"
      :y2="shape.baseline"
    />
    <path class="hub-sparkline__area" :d="shape.area" />
    <path class="hub-sparkline__line" :d="shape.line" />
    <circle
      v-if="shape.last"
      class="hub-sparkline__dot"
      :cx="shape.last.x"
      :cy="shape.last.y"
      r="2.6"
    />
  </svg>
</template>

<style scoped>
.hub-sparkline {
  display: block;
  width: 100%;
  max-width: 13rem;
  height: auto;
  overflow: visible;
}

.hub-sparkline__base {
  stroke: var(--ui-border);
  stroke-width: 1;
}

.hub-sparkline__area {
  fill: rgb(var(--ui-accent-rgb) / 15%);
}

.hub-sparkline__line {
  fill: none;
  stroke: var(--ui-accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.hub-sparkline__dot {
  fill: var(--ui-accent);
}
</style>
