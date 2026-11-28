<script setup lang="ts">
/**
 * Speaker button that reads `text` aloud with the reader's pronunciation accent. A refused
 * autoplay or a failed load is reported next to the button; clicking again retries. `label`
 * names the button (e.g. "Play “troupe”" in a list of words); without it the button is
 * called "Play audio".
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import {
  useSpeechPlayer,
  type SpeechResult,
} from 'src/composables/practice/sessions/useSpeechPlayer';
import { practiceSpeechUrl } from 'src/services/practice-api';
import { useReaderStore } from 'src/stores/reader';

const props = defineProps<{ text: string; label?: string }>();

const { t } = useI18n();
const reader = useReaderStore();
const player = useSpeechPlayer();
const { isPlaying } = player;
const result = ref<SpeechResult | null>(null);

const problem = computed(() => {
  if (result.value === 'blocked') return t('practice.common.audio.blocked');
  return result.value === 'error' ? t('practice.common.audio.error') : '';
});

async function speak(): Promise<void> {
  result.value = null;
  result.value = await player.play(practiceSpeechUrl(props.text, reader.wordPronunciation));
}

watch(
  () => props.text,
  () => {
    player.stop();
    result.value = null;
  },
);
</script>

<template>
  <span class="practice-speak-button">
    <Button
      icon="pi pi-volume-up"
      text
      rounded
      size="small"
      class="practice-speak-button__button"
      :class="{ 'practice-speak-button__button--playing': isPlaying }"
      :aria-label="label || t('practice.common.audio.play')"
      @click.stop="speak"
    />
    <span v-if="problem" class="practice-speak-button__problem" role="status">{{ problem }}</span>
  </span>
</template>

<style scoped>
.practice-speak-button {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-width: 0;
}

.practice-speak-button__button--playing {
  color: var(--ui-accent);
}

.practice-speak-button__problem {
  color: var(--color-danger);
  font-size: 0.78rem;
  line-height: 1.3;
}
</style>
