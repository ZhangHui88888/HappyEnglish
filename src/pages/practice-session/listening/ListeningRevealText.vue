<script setup lang="ts">
/**
 * The revealed sentence: English words that can be looked up, and the paragraph source text
 * behind its toggle (not offered when the sentence has none).
 */
import PracticeLookupText from 'src/components/practice/PracticeLookupText.vue';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import ListeningSourceToggle from './ListeningSourceToggle.vue';

defineProps<{ text: string; source: string }>();

const emit = defineEmits<{ lookup: [] }>();

const store = usePracticePreferencesStore();
</script>

<template>
  <div class="listening-reveal">
    <p class="listening-reveal__english">
      <PracticeLookupText :text="text" @lookup="emit('lookup')" />
    </p>
    <div v-if="source" class="listening-reveal__source">
      <ListeningSourceToggle />
      <p v-if="store.preferences.listening.showSource" class="listening-reveal__source-text">
        {{ source }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.listening-reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem 1.1rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  text-align: center;
}

.listening-reveal__english {
  margin: 0;
  font-size: 1.3rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.listening-reveal__source {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}

.listening-reveal__source-text {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.95rem;
  line-height: 1.65;
}
</style>
