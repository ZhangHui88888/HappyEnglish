<script setup lang="ts">
/** `/practice/typing`: pick a source and a mode for a typing run; below, the latest runs. */
import { useI18n } from 'vue-i18n';
import TypingHistoryPanel from '../typing/TypingHistoryPanel.vue';
import TypingStartPanel from '../typing/TypingStartPanel.vue';

const { t } = useI18n();
</script>

<template>
  <div class="practice-typing-view">
    <p class="practice-typing-view__lead">{{ t('practice.typing.view.subtitle') }}</p>
    <TypingStartPanel />
    <TypingHistoryPanel />
  </div>
</template>

<style scoped>
.practice-typing-view {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  min-width: 0;
}

.practice-typing-view__lead {
  max-width: 44rem;
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.9rem;
  line-height: 1.55;
}
</style>
