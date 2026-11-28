<script setup lang="ts">
/** Review preferences, the current review summary and "clear the review schedule". */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { practiceErrorKey } from 'src/services/practice-error';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import SettingsField from './SettingsField.vue';
import SettingsNumber from './SettingsNumber.vue';
import SettingsReviewSummary from './SettingsReviewSummary.vue';
import SettingsToggleList from './SettingsToggleList.vue';
import { useFlagItems, useSectionWriter } from './settings-fields';
import { useReviewSchedule } from './useReviewSchedule';

const { t } = useI18n();
const store = usePracticePreferencesStore();
const write = useSectionWriter('review');
const flag = useFlagItems('review');
const limitId = `${useId()}-limit`;
const { summary, clearing, cleared, clearError, askClear } = useReviewSchedule();
const { data: summaryData, loading: summaryLoading, error: summaryError } = summary;

const toggles = computed(() => [flag('addFavoritesToReview')]);
const clearedText = computed(() =>
  cleared.value === null ? '' : t('practice.settings.review.cleared', { count: cleared.value }),
);
const clearErrorText = computed(() =>
  clearError.value === null ? '' : t(practiceErrorKey(clearError.value)),
);
</script>

<template>
  <div class="settings-tab">
    <SettingsField
      :label="t('practice.settings.review.dailyLimit')"
      :hint="t('practice.settings.review.dailyLimitHint')"
      :input-id="limitId"
    >
      <SettingsNumber
        :model-value="store.preferences.review.dailyLimit"
        :range="PRACTICE_LIMITS.reviewDailyLimit"
        :input-id="limitId"
        @update:model-value="(value) => write('dailyLimit', value)"
      />
    </SettingsField>
    <SettingsToggleList :items="toggles" />
    <section class="settings-review">
      <h3 class="settings-review__title">{{ t('practice.settings.review.summary') }}</h3>
      <PracticeAsyncState :loading="summaryLoading" :error="summaryError" @retry="summary.reload">
        <SettingsReviewSummary v-if="summaryData" :summary="summaryData" />
      </PracticeAsyncState>
    </section>
    <SettingsField
      :label="t('practice.settings.review.clear')"
      :hint="t('practice.settings.review.clearHint')"
    >
      <Button
        :label="t('practice.settings.review.clearConfirm')"
        icon="pi pi-trash"
        severity="danger"
        outlined
        size="small"
        :loading="clearing"
        @click="askClear"
      />
    </SettingsField>
    <p v-if="clearedText" class="settings-review__result" role="status">{{ clearedText }}</p>
    <p v-if="clearErrorText" class="settings-review__error" role="alert">{{ clearErrorText }}</p>
  </div>
</template>

<style scoped>
.settings-review {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem 0 0.4rem;
}

.settings-review__title {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  font-weight: 600;
}

.settings-review__result,
.settings-review__error {
  margin: 0.6rem 0 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  font-size: 0.85rem;
}

.settings-review__result {
  background: var(--color-success-opacity-12);
  color: var(--color-success);
}

.settings-review__error {
  background: var(--color-danger-opacity-15);
  color: var(--color-danger);
}
</style>
