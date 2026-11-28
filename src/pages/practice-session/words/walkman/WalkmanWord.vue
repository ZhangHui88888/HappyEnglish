<script setup lang="ts">
/**
 * The word the walkman is playing: spelling, syllable split and IPA in the reader's accent,
 * and the meaning behind a toggle (preference `walkman.showMeaning`, kept between sessions).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { PracticeWord, WordSense } from 'src/models/practice';
import { phoneticOf } from 'src/pages/practice-page/mistakes/word-list-format';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';

const props = defineProps<{ word: PracticeWord }>();

const { t } = useI18n();
const store = usePracticePreferencesStore();
const reader = useReaderStore();

const showMeaning = computed(() => store.preferences.walkman.showMeaning);

const phonetic = computed(() => phoneticOf(props.word, reader.wordPronunciation));

/** Shown only when it differs from the spelling ("com·mit·tee", not "cat"). */
const syllables = computed(() =>
  props.word.syllables !== props.word.headword ? props.word.syllables : '',
);

const senses = computed<WordSense[]>(() => {
  if (props.word.senses.length > 0) return props.word.senses;
  const lines = props.word.definition.split('\n').filter((line) => line.trim() !== '');
  return lines.length > 0
    ? lines.map((text) => ({ pos: '', text }))
    : [{ pos: '', text: t('practice.common.wordCard.noDefinition') }];
});

const toggle = computed(() =>
  showMeaning.value
    ? { label: t('practice.settings.walkman.hideMeaning'), icon: 'pi pi-eye-slash' }
    : { label: t('practice.settings.walkman.showMeaning'), icon: 'pi pi-eye' },
);

function toggleMeaning(): void {
  store.update('walkman', { showMeaning: !showMeaning.value });
}
</script>

<template>
  <div class="walkman-word">
    <!-- Keyed: every new word is a new element, so its fade-in plays once per word. -->
    <div :key="word.wordKey" class="walkman-word__main">
      <p class="walkman-word__headword" lang="en">{{ word.headword }}</p>
      <p class="walkman-word__details">
        <span v-if="syllables" class="walkman-word__syllables" lang="en">{{ syllables }}</span>
        <span v-if="phonetic" class="walkman-word__phonetic">{{ phonetic }}</span>
      </p>
    </div>
    <ul v-if="showMeaning" class="walkman-word__senses">
      <li v-for="(sense, position) in senses" :key="position" class="walkman-word__sense">
        <span v-if="sense.pos" class="walkman-word__pos">{{ sense.pos }}</span>
        {{ sense.text }}
      </li>
    </ul>
    <Button
      class="walkman-word__toggle"
      :label="toggle.label"
      :icon="toggle.icon"
      text
      size="small"
      :aria-expanded="showMeaning"
      @click="toggleMeaning"
    />
  </div>
</template>

<style scoped>
.walkman-word {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  text-align: center;
}

.walkman-word__main {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
  max-width: 100%;
  animation: walkman-word-in 180ms ease-out;
}

@keyframes walkman-word-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

.walkman-word__headword {
  margin: 0;
  color: rgb(var(--ui-ink));
  font-size: calc(clamp(2.2rem, 7vw, 3.6rem) * var(--walkman-scale, 1));
  font-weight: 600;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.walkman-word__details {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.25rem 1rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: calc(1.05rem * var(--walkman-scale, 1));
}

.walkman-word__syllables {
  letter-spacing: 0.02em;
}

.walkman-word__senses {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  max-width: 34rem;
  margin: 0;
  padding: 0.75rem 1rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
  background: var(--ui-card);
  color: rgb(var(--ui-ink));
  font-size: calc(1rem * var(--walkman-scale, 1));
  line-height: 1.5;
  list-style: none;
}

.walkman-word__pos {
  margin-inline-end: 0.35rem;
  color: var(--ui-accent);
  font-style: italic;
}

@media (prefers-reduced-motion: reduce) {
  .walkman-word__main {
    animation: none;
  }
}
</style>
