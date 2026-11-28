<script setup lang="ts">
/** Progress and outcome of the newest chapter import (or pasted text), with ways to open it. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import type { ListeningMaterialSummary } from 'src/models/practice-listening';
import { ApiError } from 'src/services/api-client';
import { practiceErrorKey } from 'src/services/practice-error';
import ListeningInlineMessage from './ListeningInlineMessage.vue';
import ListeningModeButtons from './ListeningModeButtons.vue';
import type { ImportNoticeState } from './useChapterImport';
import type { ListeningTone } from 'src/composables/practice/listening/useListeningFormat';

const props = defineProps<{
  state: ImportNoticeState;
  /** The material that stays in use when the user declined to import a changed chapter again. */
  fallbackMaterial?: ListeningMaterialSummary | undefined;
}>();

const emit = defineEmits<{ retry: []; dismiss: [] }>();

const { t } = useI18n();

const TONES: Record<ImportNoticeState['phase'], ListeningTone> = {
  idle: 'info',
  importing: 'busy',
  confirming: 'info',
  declined: 'info',
  failed: 'danger',
  done: 'success',
};

function messageOf(state: ImportNoticeState): string {
  switch (state.phase) {
    case 'importing':
      return state.target.title
        ? t('practice.listening.import.importing', { title: state.target.title })
        : t('practice.listening.import.importingFromReader');
    case 'confirming':
    case 'declined':
      return t(`practice.listening.import.${state.phase}`);
    case 'failed':
      return t(practiceErrorKey(state.error));
    case 'done':
      return t(`practice.listening.import.${state.outcome}`, {
        title: state.material.title,
        count: state.material.sentenceCount,
      });
    default:
      return '';
  }
}

const notTranslated = computed(
  () =>
    props.state.phase === 'failed' &&
    props.state.error instanceof ApiError &&
    props.state.error.code === 'chapter_not_translated',
);

const message = computed(() => messageOf(props.state));
const detail = computed(() =>
  notTranslated.value ? t('practice.listening.import.notTranslated') : '',
);

const material = computed(() => {
  if (props.state.phase === 'done') return props.state.material;
  return props.state.phase === 'declined' ? props.fallbackMaterial : undefined;
});

/** Retrying cannot help a chapter without English text: it has to be translated first. */
const canRetry = computed(() => props.state.phase === 'failed' && !notTranslated.value);
const hasActions = computed(() => material.value !== undefined || canRetry.value);
/** While a request runs or the confirm dialog waits for an answer, the notice stays. */
const dismissible = computed(
  () => props.state.phase !== 'importing' && props.state.phase !== 'confirming',
);
</script>

<template>
  <ListeningInlineMessage
    v-if="state.phase !== 'idle'"
    class="listening-import-notice"
    :tone="TONES[state.phase]"
    :text="message"
    :detail="detail"
    :dismissible="dismissible"
    @dismiss="emit('dismiss')"
  >
    <template v-if="hasActions" #actions>
      <ListeningModeButtons v-if="material" :material="material" />
      <Button
        v-if="canRetry"
        size="small"
        icon="pi pi-refresh"
        severity="secondary"
        outlined
        :label="t('practice.common.actions.retry')"
        @click="emit('retry')"
      />
    </template>
  </ListeningInlineMessage>
</template>
