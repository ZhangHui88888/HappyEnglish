<script setup lang="ts">
/** The mode switcher (SPEC 6.9): the six modes; picking another one starts a new session. */
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { WORD_SESSION_MODES } from 'src/constants/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { WordSessionMode } from 'src/models/practice';
import WordPickerList, { type PickerItem } from './WordPickerList.vue';
import WordPickerPopover from './WordPickerPopover.vue';

const props = defineProps<{
  mode: WordSessionMode;
  /** Modes this session cannot switch to (a review has no walkman). */
  unavailable: readonly WordSessionMode[];
  busy: boolean;
}>();
const emit = defineEmits<{ select: [mode: WordSessionMode] }>();

const { t } = useI18n();
const { modeLabel } = usePracticeLabels();
const picker = useTemplateRef<{ hide: () => void }>('popover');

const label = computed(() => t('practice.session.toolbar.mode'));
const items = computed<PickerItem[]>(() =>
  WORD_SESSION_MODES.map((mode) => ({
    id: mode,
    label: modeLabel(mode),
    current: mode === props.mode,
    disabled: props.busy || props.unavailable.includes(mode),
  })),
);

function select(id: number | string): void {
  const mode = WORD_SESSION_MODES.find((known) => known === id);
  picker.value?.hide();
  if (mode) emit('select', mode);
}
</script>

<template>
  <WordPickerPopover
    ref="popover"
    icon="pi pi-sliders-h"
    :label="label"
    :text="modeLabel(mode)"
    :disabled="busy"
  >
    <WordPickerList :items="items" :label="label" @select="select" />
  </WordPickerPopover>
</template>
