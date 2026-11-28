<script setup lang="ts">
/**
 * A test that does not exist (an unknown or a malformed id): the reason and the way to a new
 * test, never a retry that could only fail again. The dead URL is replaced in the history.
 */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';

const { t } = useI18n();
const { openView } = usePracticeNavigation();
</script>

<template>
  <PracticeAsyncState
    :loading="false"
    :empty="true"
    :empty-text="t('practice.apiErrors.test_not_found')"
  >
    <template #empty-action>
      <Button
        icon="pi pi-plus"
        :label="t('practice.test.session.newTest')"
        @click="openView('vocab-test', undefined, { replace: true })"
      />
    </template>
  </PracticeAsyncState>
</template>
