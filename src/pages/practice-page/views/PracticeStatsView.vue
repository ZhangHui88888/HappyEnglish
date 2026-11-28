<script setup lang="ts">
/**
 * Statistics (`/practice/stats`): the review card, today's and all-time figures, the activity of
 * the chosen period (7 / 30 / 90 days), the word-list counters and the recent sessions. Switching
 * the period refetches the overview; the previous figures stay on screen, dimmed, meanwhile.
 */
import { ref, watch } from 'vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import PracticeReviewCard from 'src/components/practice/PracticeReviewCard.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { PracticeApi } from 'src/services/practice-api';
import StatsActivity from '../stats/StatsActivity.vue';
import StatsCountLinks from '../stats/StatsCountLinks.vue';
import StatsRecentSessions from '../stats/StatsRecentSessions.vue';
import StatsTiles from '../stats/StatsTiles.vue';

const days = ref<number>(PRACTICE_LIMITS.statsDays.min);
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeApi.getStats({ days: days.value }),
);
watch(days, () => void reload());
</script>

<template>
  <div class="practice-stats">
    <PracticeReviewCard />
    <PracticeAsyncState :loading="loading && !data" :error="error" @retry="reload">
      <div
        v-if="data"
        class="practice-stats__overview"
        :class="{ 'practice-stats__overview--refreshing': loading }"
        :aria-busy="loading"
      >
        <StatsTiles :overview="data" />
        <StatsActivity v-model:days="days" :daily="data.daily" :by-kind="data.byKind" />
        <StatsCountLinks :counts="data.counts" />
      </div>
    </PracticeAsyncState>
    <StatsRecentSessions />
  </div>
</template>

<style scoped>
.practice-stats {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  min-width: 0;
}

.practice-stats__overview {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  transition: opacity 160ms ease;
}

.practice-stats__overview--refreshing {
  opacity: 0.55;
}

@media (prefers-reduced-motion: reduce) {
  .practice-stats__overview {
    transition: none;
  }
}
</style>
