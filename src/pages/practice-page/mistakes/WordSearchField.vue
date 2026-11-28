<script setup lang="ts">
/**
 * Search box of a word list. The text is passed on (trimmed) 300 ms after the last keystroke,
 * at once on Enter; the browser's own clear button empties it.
 */
import { onBeforeUnmount, ref, watch } from 'vue';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import InputText from 'primevue/inputtext';

/** The learner-word endpoints reject longer search texts. */
const MAX_LENGTH = 100;
const DELAY_MS = 300;

const props = defineProps<{
  modelValue: string;
  /** Placeholder and accessible name. */
  label: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const text = ref(props.modelValue);
let timer: ReturnType<typeof setTimeout> | undefined;

function cancel(): void {
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
}

function commit(): void {
  cancel();
  const value = text.value.trim();
  if (value !== props.modelValue) emit('update:modelValue', value);
}

function schedule(): void {
  cancel();
  timer = setTimeout(commit, DELAY_MS);
}

// A reset from outside (e.g. "clear filters") replaces what was typed.
watch(
  () => props.modelValue,
  (value) => {
    if (value === text.value.trim()) return;
    cancel();
    text.value = value;
  },
);

onBeforeUnmount(cancel);
</script>

<template>
  <IconField class="word-search-field">
    <InputIcon class="pi pi-search" />
    <InputText
      v-model="text"
      class="word-search-field__input"
      type="search"
      :placeholder="label"
      :aria-label="label"
      :maxlength="MAX_LENGTH"
      @input="schedule"
      @keydown.enter.prevent="commit"
    />
  </IconField>
</template>

<style scoped>
.word-search-field {
  width: 100%;
  min-width: 0;
}

.word-search-field__input {
  width: 100%;
}
</style>
