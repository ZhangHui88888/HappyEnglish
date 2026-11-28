<script setup lang="ts">
/** Score, level, combo multiplier and lives of the word-rain game. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RAIN_RULES } from 'src/services/practice/typing/word-rain-rules';
import TypingFigureRow from './TypingFigureRow.vue';
import TypingStatTile from './TypingStatTile.vue';

const props = defineProps<{ score: number; level: number; lives: number; multiplier: number }>();

const { t } = useI18n();

const figures = computed(() => [
  { key: 'score', label: t('practice.typing.stats.score'), value: String(props.score) },
  { key: 'level', label: t('practice.typing.stats.level'), value: String(props.level) },
  {
    key: 'combo',
    label: t('practice.typing.stats.combo'),
    value: t('practice.typing.game.multiplier', { count: props.multiplier }),
  },
]);
const hearts = computed(() =>
  Array.from({ length: RAIN_RULES.lives }, (_unused, index) =>
    index < props.lives ? 'pi-heart-fill' : 'pi-heart',
  ),
);
</script>

<template>
  <TypingFigureRow>
    <TypingStatTile
      v-for="figure in figures"
      :key="figure.key"
      :label="figure.label"
      :value="figure.value"
    />
    <TypingStatTile :label="t('practice.typing.stats.lives')">
      <span
        class="rain-hud__hearts"
        role="img"
        :aria-label="t('practice.typing.game.livesValue', { count: lives })"
      >
        <i
          v-for="(icon, index) in hearts"
          :key="index"
          class="pi"
          :class="icon"
          aria-hidden="true"
        />
      </span>
    </TypingStatTile>
  </TypingFigureRow>
</template>

<style scoped>
.rain-hud__hearts {
  display: flex;
  gap: 0.3rem;
  color: var(--color-danger);
  font-size: 1.05rem;
}
</style>
