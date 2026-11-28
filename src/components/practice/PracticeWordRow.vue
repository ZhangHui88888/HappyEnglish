<script setup lang="ts">
/**
 * One word of a practice list: the spelling (or a mask while the word is still to be
 * practised), its IPA and meaning, and the row's actions (play, save, mark known…).
 */
withDefaults(
  defineProps<{
    headword: string;
    phonetic?: string | undefined;
    meaning?: string | undefined;
    /** Shows "••••" instead of the spelling. */
    masked?: boolean | undefined;
  }>(),
  { phonetic: '', meaning: '', masked: false },
);

const MASK = '••••';
</script>

<template>
  <div class="practice-word-row">
    <div class="practice-word-row__text">
      <span class="practice-word-row__line">
        <span
          class="practice-word-row__headword"
          :class="{ 'practice-word-row__headword--masked': masked }"
          lang="en"
          >{{ masked ? MASK : headword }}</span
        >
        <span v-if="phonetic" class="practice-word-row__phonetic">{{ phonetic }}</span>
      </span>
      <span v-if="meaning" class="practice-word-row__meaning">{{ meaning }}</span>
    </div>
    <div v-if="$slots.actions" class="practice-word-row__actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.practice-word-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  color: rgb(var(--ui-ink));
}

.practice-word-row__text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.practice-word-row__line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.6rem;
}

.practice-word-row__headword {
  font-size: 1rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.practice-word-row__headword--masked {
  color: var(--ui-muted);
  letter-spacing: 0.15em;
}

.practice-word-row__phonetic {
  color: var(--ui-muted);
  font-size: 0.85rem;
}

.practice-word-row__meaning {
  overflow: hidden;
  color: var(--ui-muted);
  font-size: 0.85rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.practice-word-row__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.25rem;
}
</style>
