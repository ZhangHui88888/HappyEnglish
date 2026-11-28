<script setup lang="ts" generic="T extends string">
/**
 * A radio group drawn as cards (icon, name, one-line hint) with a legend. Native radios, so
 * arrow keys move the choice and the focus ring follows the card.
 */
import { useId } from 'vue';

defineProps<{
  label: string;
  options: ReadonlyArray<{ value: T; label: string; hint: string; icon: string }>;
}>();

const model = defineModel<T>({ required: true });
const name = useId();
</script>

<template>
  <fieldset class="typing-choices">
    <legend class="typing-choices__legend">{{ label }}</legend>
    <div class="typing-choices__grid">
      <label
        v-for="option in options"
        :key="option.value"
        class="typing-choice"
        :class="{ 'typing-choice--checked': option.value === model }"
      >
        <input
          v-model="model"
          class="typing-choice__input"
          type="radio"
          :name="name"
          :value="option.value"
        />
        <i class="pi typing-choice__icon" :class="option.icon" aria-hidden="true" />
        <span class="typing-choice__text">
          <span class="typing-choice__label">{{ option.label }}</span>
          <span class="typing-choice__hint">{{ option.hint }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.typing-choices {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.typing-choices__legend {
  margin-bottom: 0.5rem;
  padding: 0;
  color: rgb(var(--ui-ink));
  font-size: 0.95rem;
  font-weight: 600;
}

.typing-choices__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
  gap: 0.5rem;
}

.typing-choice {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-card);
  cursor: pointer;
}

.typing-choice:hover {
  border-color: var(--ui-accent);
}

.typing-choice:has(.typing-choice__input:focus-visible) {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}

.typing-choice--checked {
  border-color: var(--ui-accent);
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.typing-choice__input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.typing-choice__icon {
  margin-top: 0.15rem;
  color: var(--ui-accent);
  font-size: 1.05rem;
}

.typing-choice__text {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.typing-choice__label {
  color: rgb(var(--ui-ink));
  font-size: 0.92rem;
  font-weight: 600;
}

.typing-choice__hint {
  color: var(--ui-muted);
  font-size: 0.8rem;
  line-height: 1.45;
}
</style>
