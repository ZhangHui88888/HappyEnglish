<script setup lang="ts">
/** "Recent sessions": the newest practice sessions, loaded on their own. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { PracticeApi } from 'src/services/practice-api';
import HubCard from './HubCard.vue';
import HubSessionItem from './HubSessionItem.vue';

/** Sessions the hub lists (the statistics view lists more). */
const RECENT_LIMIT = 8;

const { t } = useI18n();
const { openWordSession } = usePracticeNavigation();
const { data, loading, error, reload } = useAsyncResource(() =>
  PracticeApi.listSessions({ limit: RECENT_LIMIT }),
);

const sessions = computed(() => data.value?.sessions ?? []);
</script>

<template>
  <HubCard :title="t('practice.hub.recent.title')" icon="pi pi-history">
    <PracticeAsyncState
      :loading="loading"
      :error="error"
      :empty="sessions.length === 0"
      :empty-text="t('practice.hub.recent.empty')"
      @retry="reload"
    >
      <ul class="hub-recent">
        <HubSessionItem
          v-for="session in sessions"
          :key="session.id"
          :session="session"
          @open="openWordSession(session.id)"
        />
      </ul>
    </PracticeAsyncState>
  </HubCard>
</template>

<style scoped>
.hub-recent {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
