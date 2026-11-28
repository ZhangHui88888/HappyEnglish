<script setup lang="ts">
/**
 * `/practice/session/typing?source=…&mode=…[&book=&chapter=][&material=]`. The link is read
 * once (a new query re-creates this view); an incomplete link gets an explanation and a way back.
 */
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Button from 'primevue/button';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { parseTypingTarget } from 'src/services/practice/typing/typing-target';
import TypingSessionRun from './TypingSessionRun.vue';

const { t } = useI18n();
const route = useRoute();
const { exitSession } = usePracticeNavigation();

const target = parseTypingTarget(route.query);
const back = (): void => exitSession('typing');
</script>

<template>
  <TypingSessionRun v-if="target" :target="target" />
  <PracticeSessionShell v-else :title="t('practice.typing.title')" :progress="0" @exit="back">
    <div class="typing-invalid-link" role="alert">
      <i class="pi pi-link typing-invalid-link__icon" aria-hidden="true" />
      <p class="typing-invalid-link__text">{{ t('practice.typing.session.invalidLink') }}</p>
      <Button icon="pi pi-arrow-left" :label="t('practice.common.actions.back')" @click="back" />
    </div>
  </PracticeSessionShell>
</template>

<style scoped>
.typing-invalid-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2.5rem 1rem;
  color: var(--ui-muted);
  text-align: center;
}

.typing-invalid-link__icon {
  color: var(--color-danger);
  font-size: 1.5rem;
}

.typing-invalid-link__text {
  max-width: 30rem;
  margin: 0;
  line-height: 1.5;
}
</style>
