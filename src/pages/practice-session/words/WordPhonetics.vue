<script setup lang="ts">
/** British and American IPA of a word, the reader's accent first, each with its own speaker. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { DictionaryAccent } from 'src/models/learning';
import type { PracticeWord } from 'src/models/practice';

const props = defineProps<{ word: PracticeWord; accent: DictionaryAccent }>();
const emit = defineEmits<{ play: [accent: DictionaryAccent] }>();

const { t } = useI18n();

const entries = computed(() => {
  const all = [
    {
      accent: 'en-GB' as const,
      name: t('practice.common.labels.accentUk'),
      ipa: props.word.phoneticUk,
    },
    {
      accent: 'en-US' as const,
      name: t('practice.common.labels.accentUs'),
      ipa: props.word.phoneticUs,
    },
  ];
  const first = (entry: { accent: DictionaryAccent }): number =>
    entry.accent === props.accent ? 0 : 1;
  return all
    .filter((entry) => entry.ipa)
    .sort((left, right) => first(left) - first(right))
    .map((entry) => ({
      ...entry,
      label: t('practice.session.actions.playAccent', { accent: entry.name }),
    }));
});
</script>

<template>
  <ul v-if="entries.length > 0" class="word-phonetics">
    <li v-for="entry in entries" :key="entry.accent" class="word-phonetics__entry">
      <span class="word-phonetics__accent">{{ entry.name }}</span>
      <span class="word-phonetics__ipa" lang="en">{{ entry.ipa }}</span>
      <Button
        icon="pi pi-volume-up"
        text
        rounded
        size="small"
        severity="secondary"
        :aria-label="entry.label"
        @click="emit('play', entry.accent)"
      />
    </li>
  </ul>
</template>

<style scoped>
.word-phonetics {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.25rem 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.word-phonetics__entry {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.word-phonetics__accent {
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.word-phonetics__ipa {
  font-size: 1rem;
}
</style>
