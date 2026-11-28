<script setup lang="ts">
/**
 * Shown while the dictionary is not imported: built-in books are generated from it (SPEC 6.1),
 * custom word books work without it.
 */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';

const emit = defineEmits<{ create: [] }>();

const { t } = useI18n();

/** The project's import script (a command, not UI text). */
const IMPORT_COMMAND = 'bun run dictionary:import';
</script>

<template>
  <section class="books-dictionary-notice" aria-labelledby="books-dictionary-notice-title">
    <i class="pi pi-database books-dictionary-notice__icon" aria-hidden="true" />
    <div class="books-dictionary-notice__copy">
      <h2 id="books-dictionary-notice-title" class="books-dictionary-notice__title">
        {{ t('practice.books.dictionary.title') }}
      </h2>
      <p class="books-dictionary-notice__text">{{ t('practice.books.dictionary.body') }}</p>
      <code class="books-dictionary-notice__command">{{ IMPORT_COMMAND }}</code>
      <p class="books-dictionary-notice__text">{{ t('practice.books.dictionary.custom') }}</p>
      <Button
        class="books-dictionary-notice__create"
        size="small"
        icon="pi pi-plus"
        :label="t('practice.books.editor.open')"
        @click="emit('create')"
      />
    </div>
  </section>
</template>

<style scoped>
.books-dictionary-notice {
  display: flex;
  gap: 0.9rem;
  padding: 1.1rem 1.2rem;
  border: 1px dashed var(--ui-border);
  border-radius: 14px;
  background: var(--ui-panel);
  color: rgb(var(--ui-ink));
}

.books-dictionary-notice__icon {
  margin-top: 0.2rem;
  color: var(--ui-accent);
  font-size: 1.3rem;
}

.books-dictionary-notice__copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  min-width: 0;
}

.books-dictionary-notice__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.books-dictionary-notice__text {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.86rem;
  line-height: 1.55;
}

.books-dictionary-notice__command {
  max-width: 100%;
  padding: 0.35rem 0.6rem;
  overflow-x: auto;
  border-radius: 8px;
  background: var(--white-opacity-6);
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 0.85rem;
  white-space: nowrap;
}

.books-dictionary-notice__create {
  margin-top: 0.25rem;
}
</style>
