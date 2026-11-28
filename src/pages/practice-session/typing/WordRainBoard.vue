<script setup lang="ts">
/** The word-rain game: HUD above the playing field; the start and pause cards come from the stage. */
import { computed } from 'vue';
import { comboMultiplier, rainLevel } from 'src/services/practice/typing/word-rain-rules';
import TypingStage from './TypingStage.vue';
import WordRainField from './WordRainField.vue';
import WordRainHud from './WordRainHud.vue';
import type { RainController } from './rain-controller';
import type { TypingRun } from './typing-run';

const props = defineProps<{ run: TypingRun; controller: RainController }>();

const state = computed(() => props.controller.state.value);
const misses = computed(() => props.controller.misses.value);
</script>

<template>
  <div class="word-rain">
    <WordRainHud
      v-if="state"
      :score="state.score"
      :level="rainLevel(state.cleared)"
      :lives="state.lives"
      :multiplier="comboMultiplier(state.combo)"
    />
    <TypingStage
      :run="run"
      :autofocus="false"
      @type="controller.type"
      @erase="controller.erase"
      @erase-word="controller.eraseWord"
    >
      <WordRainField
        v-if="state"
        :words="state.words"
        :lanes="state.settings.lanes"
        :target-id="state.targetId"
        :misses="misses"
      />
    </TypingStage>
  </div>
</template>

<style scoped>
.word-rain {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
</style>
