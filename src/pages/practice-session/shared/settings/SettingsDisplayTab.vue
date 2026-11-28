<script setup lang="ts">
/** Display preferences of word sessions: study mode, example, IPA, meaning, syllables, size. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import SettingsChoice from './SettingsChoice.vue';
import SettingsField from './SettingsField.vue';
import SettingsToggleList from './SettingsToggleList.vue';
import { useSectionWriter, useShownFlags } from './settings-fields';
import { useFieldFilter } from './settings-scope';

const { t } = useI18n();
const store = usePracticePreferencesStore();
const write = useSectionWriter('display');
const flags = useShownFlags('display');
const shows = useFieldFilter();
const scaleId = `${useId()}-scale`;

const toggles = computed(() =>
  flags(['studyMode', 'showExample', 'showPhonetic', 'showMeaning', 'showSyllables']),
);

const scaleOptions = computed(() =>
  PRACTICE_LIMITS.fontScales.map((scale) => ({
    value: scale,
    label: t('practice.common.units.percent', { count: Math.round(scale * 100) }),
  })),
);
</script>

<template>
  <div class="settings-tab">
    <SettingsToggleList :items="toggles" />
    <SettingsField
      v-if="shows('display.fontScale')"
      :label="t('practice.settings.display.fontScale')"
      :hint="t('practice.settings.display.fontScaleHint')"
      :label-id="scaleId"
    >
      <SettingsChoice
        :model-value="store.preferences.display.fontScale"
        :options="scaleOptions"
        :labelledby="scaleId"
        @update:model-value="(value) => write('fontScale', value)"
      />
    </SettingsField>
  </div>
</template>
