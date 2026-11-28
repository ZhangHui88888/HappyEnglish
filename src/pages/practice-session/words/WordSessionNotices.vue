<script setup lang="ts">
/**
 * Inline notices above the step (never toasts inside a session): study mode, the speech service
 * being down (with the modes that need no audio), answers the server refused or that wait for
 * a retry, and the latest learner action ("marked as known" with undo, or a failed request).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { WordSessionMode } from 'src/models/practice';
import type { WordNotice } from './word-session-learner';

const props = defineProps<{
  notice: WordNotice | null;
  reportFailed: boolean;
  /** Answers waiting for a retry after a failed request. */
  unsaved: number;
  studyMode: boolean;
  /** Modes without audio to offer while the speech service is down; empty otherwise. */
  silentModes: readonly WordSessionMode[];
}>();
const emit = defineEmits<{ undo: []; dismiss: []; studyOff: []; mode: [mode: WordSessionMode] }>();

const { t } = useI18n();
const { modeLabel } = usePracticeLabels();

const noticeText = computed(() => {
  const notice = props.notice;
  if (!notice) return '';
  return notice.kind === 'known'
    ? t('practice.session.notices.known', { word: notice.headword })
    : t(notice.messageKey);
});
const canUndo = computed(() => props.notice?.kind === 'known');
/** Answers the server refused (an alert) and answers that wait for a retry. */
const saveLines = computed(() => [
  ...(props.reportFailed
    ? [{ id: 'failed', role: 'alert', text: t('practice.session.notices.reportFailed') }]
    : []),
  ...(props.unsaved > 0
    ? [
        {
          id: 'unsaved',
          role: 'status',
          text: t('practice.session.notices.unsaved', { count: props.unsaved }),
        },
      ]
    : []),
]);
</script>

<template>
  <div class="word-session-notices">
    <p v-if="studyMode" class="word-session-notices__line word-session-notices__line--info">
      <span>{{ t('practice.session.notices.studyMode') }}</span>
      <Button
        size="small"
        text
        :label="t('practice.session.notices.studyModeOff')"
        @click="emit('studyOff')"
      />
    </p>
    <p
      v-if="silentModes.length > 0"
      class="word-session-notices__line word-session-notices__line--warning"
      role="status"
    >
      <span>{{ t('practice.apiErrors.tts_unavailable') }}</span>
      <span>{{ t('practice.session.notices.silentModes') }}</span>
      <Button
        v-for="mode in silentModes"
        :key="mode"
        size="small"
        outlined
        :label="modeLabel(mode)"
        @click="emit('mode', mode)"
      />
    </p>
    <p
      v-for="line in saveLines"
      :key="line.id"
      class="word-session-notices__line word-session-notices__line--warning"
      :role="line.role"
    >
      {{ line.text }}
    </p>
    <p v-if="noticeText" class="word-session-notices__line" role="status">
      <span>{{ noticeText }}</span>
      <Button
        v-if="canUndo"
        size="small"
        text
        icon="pi pi-undo"
        :label="t('practice.common.actions.undo')"
        @click="emit('undo')"
      />
      <Button
        size="small"
        text
        rounded
        severity="secondary"
        icon="pi pi-times"
        :aria-label="t('practice.common.actions.close')"
        @click="emit('dismiss')"
      />
    </p>
  </div>
</template>

<style scoped>
.word-session-notices {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
}

.word-session-notices:empty {
  display: none;
}

.word-session-notices__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.35rem 0.6rem;
  max-width: 40rem;
  margin: 0;
  padding: 0.4rem 0.85rem;
  border-radius: 0.625rem;
  background: var(--white-opacity-6);
  font-size: 0.875rem;
}

.word-session-notices__line--info {
  background: rgb(var(--ui-accent-rgb) / 15%);
}

.word-session-notices__line--warning {
  background: var(--color-warning-opacity-12);
  color: var(--color-warning-200);
}
</style>
