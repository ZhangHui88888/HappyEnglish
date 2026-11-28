<script setup lang="ts">
/**
 * The example sentence of a word (SPEC 6.5): with the word blanked while it is being answered,
 * complete (with its translation, when there is one) afterwards.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { WordExample } from 'src/models/practice';
import { blankExample } from 'src/shared/practice-words';

const props = defineProps<{ example: WordExample; blanked: boolean }>();
const emit = defineEmits<{ play: [] }>();

const { t } = useI18n();

const sentence = computed(() =>
  props.blanked ? blankExample(props.example.en, props.example.match) : props.example.en,
);
const translation = computed(() => (props.blanked ? '' : props.example.zh.trim()));
const playLabel = computed(() => t('practice.session.actions.playExample'));
</script>

<template>
  <figure class="word-example-line">
    <div class="word-example-line__row">
      <blockquote class="word-example-line__sentence" lang="en">{{ sentence }}</blockquote>
      <Button
        v-tooltip.top="playLabel"
        icon="pi pi-volume-up"
        text
        rounded
        size="small"
        severity="secondary"
        :aria-label="playLabel"
        @click="emit('play')"
      />
    </div>
    <figcaption v-if="translation" class="word-example-line__translation">
      {{ translation }}
    </figcaption>
  </figure>
</template>

<style scoped>
.word-example-line {
  margin: 0;
  color: rgb(var(--ui-ink) / 85%);
}

.word-example-line__row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
}

.word-example-line__sentence {
  margin: 0;
  font-size: calc(1.05rem * var(--word-scale, 1));
  font-style: italic;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.word-example-line__translation {
  margin-top: 0.25rem;
  color: var(--ui-muted);
  font-size: 0.9rem;
}
</style>
