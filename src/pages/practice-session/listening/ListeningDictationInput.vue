<script setup lang="ts">
/**
 * Answer box of sentence dictation, following the input contract of SPEC 6.9: English, no
 * autocorrect, no name, no form. Enter emits `enter`, Shift+Enter starts a new line; while an
 * input method composes text, Enter belongs to it and the IME hint is shown.
 */
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Textarea from 'primevue/textarea';
import { PRACTICE_LIMITS } from 'src/constants/practice';

defineProps<{ modelValue: string; readonly: boolean }>();

const emit = defineEmits<{ 'update:modelValue': [value: string]; enter: [] }>();

const { t } = useI18n();
const composing = ref(false);
const box = ref<HTMLElement | null>(null);

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter' || event.shiftKey) return;
  if (event.isComposing || composing.value) return;
  event.preventDefault();
  emit('enter');
}

function focus(): void {
  box.value?.querySelector('textarea')?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div ref="box" class="listening-input">
    <Textarea
      class="listening-input__field"
      :model-value="modelValue"
      :readonly="readonly"
      :maxlength="PRACTICE_LIMITS.dictationInputLength"
      :placeholder="t('practice.listeningSession.dictation.placeholder')"
      :aria-label="t('practice.listeningSession.dictation.prompt')"
      rows="2"
      auto-resize
      lang="en"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      @update:model-value="emit('update:modelValue', $event ?? '')"
      @keydown="onKeydown"
      @compositionstart="composing = true"
      @compositionend="composing = false"
    />
    <p v-if="composing" class="listening-input__hint listening-input__hint--ime" role="status">
      {{ t('practice.listeningSession.dictation.imeHint') }}
    </p>
    <p v-else class="listening-input__hint">
      {{ t('practice.listeningSession.dictation.keyHint') }}
    </p>
  </div>
</template>

<style scoped>
.listening-input {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.listening-input__field {
  width: 100%;
  min-height: 4.5rem;
  font-size: 1.15rem;
  line-height: 1.55;
}

.listening-input__hint {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.78rem;
}

.listening-input__hint--ime {
  color: var(--color-warning-200);
}
</style>
