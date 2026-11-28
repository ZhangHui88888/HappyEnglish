<script setup lang="ts">
/**
 * Listening options in a popover: normal and slow speed, auto-play, and the pronunciation
 * accent (the reader's accent, shared with the rest of the app). Changes apply to the next play.
 * Escape closes the popover from every control and gives the focus back to the button.
 */
import { computed, ref, useId, type ComponentPublicInstance } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Popover from 'primevue/popover';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import ToggleSwitch from 'primevue/toggleswitch';
import { PRACTICE_LIMITS, type PracticeRange } from 'src/constants/practice';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore, type WordPronunciationMode } from 'src/stores/reader';

const { t, locale } = useI18n();
const store = usePracticePreferencesStore();
const reader = useReaderStore();
const panel = ref<InstanceType<typeof Popover> | null>(null);
const trigger = ref<ComponentPublicInstance | null>(null);
const accentLabelId = useId();
const listening = computed(() => store.preferences.listening);

/** Every step of `range` (plus the current value when it is off the grid), as "0.75×". */
function rateOptions(
  range: PracticeRange,
  current: number,
): Array<{ label: string; value: number }> {
  const format = new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2 });
  const steps = Math.round((range.max - range.min) / range.step);
  const values = Array.from(
    { length: steps + 1 },
    (_, index) => Math.round((range.min + index * range.step) * 100) / 100,
  );
  if (!values.includes(current)) values.push(current);
  return values
    .sort((a, b) => a - b)
    .map((value) => ({ value, label: `${format.format(value)}×` }));
}

const speedOptions = computed(() =>
  rateOptions(PRACTICE_LIMITS.playRate, listening.value.playRate),
);
const slowOptions = computed(() => rateOptions(PRACTICE_LIMITS.slowRate, listening.value.slowRate));
const accents = computed(() => [
  { value: 'en-GB', label: t('practice.common.labels.accentUk') },
  { value: 'en-US', label: t('practice.common.labels.accentUs') },
]);

const setSpeed = (playRate: number): void => store.update('listening', { playRate });
const setSlowSpeed = (slowRate: number): void => store.update('listening', { slowRate });
const setAutoPlay = (autoPlay: boolean): void => store.update('listening', { autoPlay });

function setAccent(value: WordPronunciationMode | null): void {
  if (value) reader.wordPronunciation = value;
}

function toggle(event: Event): void {
  panel.value?.toggle(event);
}

/**
 * A PrimeVue Select stops every Escape it gets, so the popover never hears it while a select has
 * the focus. Listening in the capture phase closes the popover first — unless the select's own
 * list is open: that Escape closes the list only.
 */
function onEscape(event: KeyboardEvent): void {
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target?.getAttribute('aria-expanded') === 'true') return;
  event.stopPropagation();
  panel.value?.hide();
  (trigger.value?.$el as HTMLElement | undefined)?.focus();
}
</script>

<template>
  <Button
    ref="trigger"
    v-tooltip.bottom="t('practice.listeningSession.toolbar.options')"
    icon="pi pi-cog"
    severity="secondary"
    text
    rounded
    aria-haspopup="dialog"
    :aria-label="t('practice.listeningSession.toolbar.options')"
    @click="toggle"
  />
  <Popover ref="panel">
    <div class="listening-options" @keydown.capture.esc="onEscape">
      <div class="listening-options__row">
        <span>{{ t('practice.common.labels.speed') }}</span>
        <Select
          :model-value="listening.playRate"
          :options="speedOptions"
          option-label="label"
          option-value="value"
          :aria-label="t('practice.common.labels.speed')"
          @update:model-value="setSpeed"
        />
      </div>
      <div class="listening-options__row">
        <span>{{ t('practice.listeningSession.options.slowSpeed') }}</span>
        <Select
          :model-value="listening.slowRate"
          :options="slowOptions"
          option-label="label"
          option-value="value"
          :aria-label="t('practice.listeningSession.options.slowSpeed')"
          @update:model-value="setSlowSpeed"
        />
      </div>
      <div class="listening-options__row">
        <span>{{ t('practice.listeningSession.options.autoPlay') }}</span>
        <ToggleSwitch
          :model-value="listening.autoPlay"
          :aria-label="t('practice.listeningSession.options.autoPlay')"
          @update:model-value="setAutoPlay"
        />
      </div>
      <div class="listening-options__row">
        <span :id="accentLabelId">{{ t('practice.common.labels.accent') }}</span>
        <SelectButton
          :model-value="reader.wordPronunciation"
          :options="accents"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          :aria-labelledby="accentLabelId"
          @update:model-value="setAccent"
        />
      </div>
    </div>
  </Popover>
</template>

<style scoped>
.listening-options {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: min(20rem, calc(100vw - 3rem));
}

.listening-options__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.9rem;
}
</style>
