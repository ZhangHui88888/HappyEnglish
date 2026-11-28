<script setup lang="ts">
/**
 * Study hub (`/practice`): where to continue, the review, today's figures, today's plan, every
 * practice area and the newest sessions. Each card loads and fails on its own; today's figures
 * and the counters of the entry grid share one statistics request. Two columns once the content
 * is wide enough (continue and review side by side), one column on phones.
 */
import PracticeReviewCard from 'src/components/practice/PracticeReviewCard.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { PracticeApi } from 'src/services/practice-api';
import HubContinueCard from '../hub/HubContinueCard.vue';
import HubEntryGrid from '../hub/HubEntryGrid.vue';
import HubPlanCard from '../hub/HubPlanCard.vue';
import HubRecentCard from '../hub/HubRecentCard.vue';
import HubTodayCard from '../hub/HubTodayCard.vue';

/** The shortest statistics window: one week for the trend line of the "Today" card. */
const STATS_DAYS = PRACTICE_LIMITS.statsDays.min;

const {
  data: stats,
  loading: statsLoading,
  error: statsError,
  reload: reloadStats,
} = useAsyncResource(() => PracticeApi.getStats({ days: STATS_DAYS }));
</script>

<template>
  <div class="practice-hub">
    <div class="practice-hub__grid">
      <HubContinueCard />
      <PracticeReviewCard />
      <HubTodayCard
        :overview="stats"
        :loading="statsLoading"
        :error="statsError"
        @retry="reloadStats"
      />
      <HubPlanCard />
      <HubEntryGrid class="practice-hub__wide" :counts="stats?.counts" />
      <HubRecentCard class="practice-hub__wide" />
    </div>
  </div>
</template>

<style scoped>
/* The columns follow the width the shell leaves for the view, not the window's. */
.practice-hub {
  min-width: 0;
  container-type: inline-size;
}

.practice-hub__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

@container (min-width: 46rem) {
  .practice-hub__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.1rem;
  }

  .practice-hub__wide {
    grid-column: 1 / -1;
  }
}
</style>
