<script setup lang="ts">
/**
 * Drill session (`/practice/session/drill?type=&count=[&seed=]`): checks the query, then runs the
 * drill. The round seed lets a reload restore the running round.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Button from 'primevue/button';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import {
  isDrillType,
  parseDrillCount,
  parseDrillSeed,
} from 'src/services/practice/drills/drill-types';
import DrillRunScreen from './DrillRunScreen.vue';

const route = useRoute();
const { t } = useI18n();
const navigation = usePracticeNavigation();

const type = computed(() => {
  const raw = route.query.type;
  return isDrillType(raw) ? raw : undefined;
});
const count = computed(() => parseDrillCount(route.query.count));
const seed = computed(() => parseDrillSeed(route.query.seed));
</script>

<template>
  <DrillRunScreen v-if="type" :type="type" :count="count" :seed="seed" />
  <div v-else class="drill-session-unknown" role="alert">
    <i class="pi pi-question-circle drill-session-unknown__icon" aria-hidden="true" />
    <p class="drill-session-unknown__text">{{ t('practice.drills.session.unknown') }}</p>
    <Button
      icon="pi pi-arrow-left"
      :label="t('practice.drills.session.backToDrills')"
      @click="navigation.openView('drills')"
    />
  </div>
</template>

<style scoped>
.drill-session-unknown {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 1.25rem;
  color: var(--ui-muted);
  text-align: center;
}

.drill-session-unknown__icon {
  font-size: 1.6rem;
}

.drill-session-unknown__text {
  margin: 0;
  font-size: 0.95rem;
}
</style>
