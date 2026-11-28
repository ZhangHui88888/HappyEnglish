<script setup lang="ts">
/**
 * Sound preferences. The accent is the reader's `wordPronunciation`, the one place that says
 * which voice the app speaks with; everything else is the practice `sound` section.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore, type WordPronunciationMode } from 'src/stores/reader';
import SettingsChoice from './SettingsChoice.vue';
import SettingsField from './SettingsField.vue';
import SettingsSlider from './SettingsSlider.vue';
import SettingsToggleList from './SettingsToggleList.vue';
import { useSectionWriter, useShownFlags } from './settings-fields';
import { useFieldFilter } from './settings-scope';

const { t } = useI18n();
const store = usePracticePreferencesStore();
const reader = useReaderStore();
const write = useSectionWriter('sound');
const flags = useShownFlags('sound');
const shows = useFieldFilter();
const uid = useId();
const ids = { accent: `${uid}-accent`, volume: `${uid}-volume` };

const effects = computed(() => flags(['keySound', 'resultSound', 'completeSound']));
const lookup = computed(() => flags(['autoPlayOnLookup']));

const accentOptions = computed<Array<{ value: WordPronunciationMode; label: string }>>(() => [
  { value: 'en-GB', label: t('practice.common.labels.accentUk') },
  { value: 'en-US', label: t('practice.common.labels.accentUs') },
]);

const volume = computed(() => store.preferences.sound.volume);
const volumeText = computed(() =>
  t('practice.common.units.percent', { count: Math.round(volume.value * 100) }),
);

function setAccent(value: WordPronunciationMode): void {
  reader.wordPronunciation = value;
}
</script>

<template>
  <div class="settings-tab">
    <SettingsField
      v-if="shows('sound.accent')"
      :label="t('practice.settings.sound.accent')"
      :hint="t('practice.settings.sound.accentHint')"
      :label-id="ids.accent"
    >
      <SettingsChoice
        :model-value="reader.wordPronunciation"
        :options="accentOptions"
        :labelledby="ids.accent"
        @update:model-value="setAccent"
      />
    </SettingsField>
    <SettingsToggleList :items="effects" />
    <SettingsField
      v-if="shows('sound.volume')"
      :label="t('practice.settings.sound.volume')"
      :hint="t('practice.settings.sound.volumeHint')"
      :label-id="ids.volume"
    >
      <SettingsSlider
        :model-value="volume"
        :range="PRACTICE_LIMITS.volume"
        :value-text="volumeText"
        :labelledby="ids.volume"
        @update:model-value="(value) => write('volume', value)"
      />
    </SettingsField>
    <SettingsToggleList :items="lookup" />
  </div>
</template>
