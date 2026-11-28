<script setup lang="ts">
/** The learner's own words for typing: a text box with a live count of usable entries. */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import Textarea from 'primevue/textarea';
import { customTypingEntries } from 'src/services/practice/typing/custom-words';
import { TYPING_TEXT_LIMITS } from 'src/services/practice/typing/typing-text';

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const inputId = useId();
const count = computed(() => customTypingEntries(model.value).length);
</script>

<template>
  <div class="typing-custom">
    <label class="typing-custom__label" :for="inputId">
      {{ t('practice.typing.view.customLabel') }}
    </label>
    <Textarea
      :id="inputId"
      v-model="model"
      class="typing-custom__input"
      rows="6"
      :maxlength="TYPING_TEXT_LIMITS.customLength"
      :placeholder="t('practice.typing.view.customPlaceholder')"
      spellcheck="false"
      autocapitalize="off"
    />
    <div class="typing-custom__meta">
      <span>{{ t('practice.typing.view.customCount', { count }) }}</span>
      <span>{{ t('practice.typing.view.customKept') }}</span>
    </div>
  </div>
</template>

<style scoped>
.typing-custom {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.typing-custom__label {
  font-size: 0.85rem;
  font-weight: 600;
}

.typing-custom__input {
  width: 100%;
  font-family: 'JetBrains Mono', 'SF Mono', Menlo, Consolas, monospace;
}

.typing-custom__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  color: var(--ui-muted);
  font-size: 0.78rem;
}
</style>
