<script setup lang="ts">
/**
 * Continuous playback (音频播放模式, SPEC 6.12): every sentence of the run in a list, the one
 * playing highlighted and kept in view; click a sentence to play from there; repeat one
 * sentence; show / hide English and source. Shortcuts of scope `playback`.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import ListeningAudioNotice from './ListeningAudioNotice.vue';
import ListeningPlaybackControls from './ListeningPlaybackControls.vue';
import ListeningPlaybackRow from './ListeningPlaybackRow.vue';
import type { ListeningRun } from './listening-run';
import { paragraphEnds } from './listening-sentences';

const props = defineProps<{ run: ListeningRun }>();

const { t } = useI18n();
const store = usePracticePreferencesStore();
const { sentences, cursor } = props.run.core;
const { issue, errorCode } = props.run.audio;
const { playback } = props.run;
const { playing, showEnglish } = playback;
const list = ref<HTMLElement | null>(null);

const ends = computed(() => paragraphEnds(sentences.value));
const hasSource = computed(() => sentences.value.some((sentence) => sentence.textZh !== ''));

/** The paragraph source shown below the sentence at `index`, `''` for none. */
function sourceAt(index: number): string {
  const sentence = sentences.value[index];
  const shown = store.preferences.listening.showSource && ends.value[index] === true;
  return shown && sentence ? sentence.textZh : '';
}

usePracticeShortcuts('playback', {
  'playback.pause': () => playback.toggle(),
  'playback.previous': () => playback.step(-1),
  'playback.next': () => playback.step(1),
});

function scrollToCurrent(): void {
  const row = list.value?.querySelector<HTMLElement>('.listening-row.is-current');
  if (!row || typeof row.scrollIntoView !== 'function') return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
}

onMounted(scrollToCurrent);
watch(cursor, () => void nextTick(scrollToCurrent));
</script>

<template>
  <section class="listening-stage">
    <ListeningAudioNotice
      :issue="issue"
      :error-code="errorCode"
      @retry="playback.start()"
      @skip="playback.jump(cursor + 1)"
    />
    <ListeningPlaybackControls :playback="playback" :has-source="hasSource" />
    <ol
      ref="list"
      class="listening-playback__list"
      :aria-label="t('practice.listeningSession.playback.list')"
    >
      <ListeningPlaybackRow
        v-for="(sentence, index) in sentences"
        :key="sentence.id"
        :sentence="sentence"
        :current="index === cursor"
        :playing="playing"
        :show-english="showEnglish"
        :source="sourceAt(index)"
        @jump="playback.jump(index)"
        @lookup="playback.pause()"
      />
    </ol>
  </section>
</template>

<style scoped src="./listening-stage.css"></style>

<style scoped>
.listening-playback__list {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
