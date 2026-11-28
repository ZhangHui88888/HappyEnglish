<script setup lang="ts">
/** Answering preferences: loop, correction, auto-submit, order, continuous dictation, audio. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import SettingsChoice from './SettingsChoice.vue';
import SettingsField from './SettingsField.vue';
import SettingsNumber from './SettingsNumber.vue';
import SettingsSlider from './SettingsSlider.vue';
import SettingsToggleList from './SettingsToggleList.vue';
import { useSectionWriter, useShownFlags } from './settings-fields';
import { useFieldFilter } from './settings-scope';

const { t, locale } = useI18n();
const store = usePracticePreferencesStore();
const write = useSectionWriter('answer');
const flags = useShownFlags('answer');
const shows = useFieldFilter();
const uid = useId();
const ids = { gap: `${uid}-gap`, rate: `${uid}-rate`, count: `${uid}-count` };

const answer = computed(() => store.preferences.answer);

const toggles = computed(() =>
  flags(
    ['wrongLoop', 'requireCorrection', 'keepAnswerVisible', 'autoSubmit', 'shuffle', 'continuous'],
    (field) => field === 'keepAnswerVisible' && !answer.value.requireCorrection,
  ),
);

const rateText = computed(() =>
  t('practice.settings.answer.playRateValue', {
    rate: new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2 }).format(
      answer.value.playRate,
    ),
  }),
);

const countOptions = computed(() => {
  const { min, max } = PRACTICE_LIMITS.playCount;
  return Array.from({ length: max - min + 1 }, (_unused, offset) => ({
    value: min + offset,
    label: new Intl.NumberFormat(locale.value).format(min + offset),
  }));
});
</script>

<template>
  <div class="settings-tab">
    <SettingsToggleList :items="toggles" />
    <SettingsField
      v-if="shows('answer.continuousGapSeconds')"
      :label="t('practice.settings.answer.continuousGapSeconds')"
      :hint="t('practice.settings.answer.continuousGapSecondsHint')"
      :input-id="ids.gap"
    >
      <SettingsNumber
        :model-value="answer.continuousGapSeconds"
        :range="PRACTICE_LIMITS.continuousGapSeconds"
        :input-id="ids.gap"
        :disabled="!answer.continuous"
        @update:model-value="(value) => write('continuousGapSeconds', value)"
      />
    </SettingsField>
    <SettingsField
      v-if="shows('answer.playRate')"
      :label="t('practice.settings.answer.playRate')"
      :label-id="ids.rate"
    >
      <SettingsSlider
        :model-value="answer.playRate"
        :range="PRACTICE_LIMITS.playRate"
        :value-text="rateText"
        :labelledby="ids.rate"
        @update:model-value="(value) => write('playRate', value)"
      />
    </SettingsField>
    <SettingsField
      v-if="shows('answer.playCount')"
      :label="t('practice.settings.answer.playCount')"
      :hint="t('practice.settings.answer.playCountHint')"
      :label-id="ids.count"
    >
      <SettingsChoice
        :model-value="answer.playCount"
        :options="countOptions"
        :labelledby="ids.count"
        @update:model-value="(value) => write('playCount', value)"
      />
    </SettingsField>
  </div>
</template>
