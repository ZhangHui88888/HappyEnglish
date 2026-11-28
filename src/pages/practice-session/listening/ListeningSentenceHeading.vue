<script setup lang="ts">
/** "Sentence N", the material it comes from (sentence mistakes) and what to do. */
import { useI18n } from 'vue-i18n';

defineProps<{
  ordinal: number;
  prompt: string;
  /** Title of the sentence's material, shown for the mistake book only. */
  materialTitle?: string | undefined;
}>();

const { t } = useI18n();
</script>

<template>
  <header class="listening-heading">
    <p class="listening-heading__meta">
      <span class="listening-heading__number">
        {{ t('practice.listeningSession.sentenceNumber', { n: ordinal }) }}
      </span>
      <span v-if="materialTitle" class="listening-heading__material">
        {{ t('practice.listeningSession.fromMaterial', { title: materialTitle }) }}
      </span>
    </p>
    <p class="listening-heading__prompt">{{ prompt }}</p>
  </header>
</template>

<style scoped>
.listening-heading {
  text-align: center;
}

.listening-heading__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.25rem 0.75rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.8rem;
}

.listening-heading__number {
  font-variant-numeric: tabular-nums;
}

.listening-heading__material {
  overflow-wrap: anywhere;
}

.listening-heading__prompt {
  margin: 0.35rem 0 0;
  font-size: 1rem;
  line-height: 1.5;
}
</style>
