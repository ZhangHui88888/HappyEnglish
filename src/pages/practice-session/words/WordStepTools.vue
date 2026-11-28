<script setup lang="ts">
/** The speaker that replays the word and, while answering, the eye that reveals the answer. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';

defineProps<{ canReveal: boolean }>();
const emit = defineEmits<{ replay: []; reveal: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="word-step-tools">
    <Button
      v-tooltip.bottom="t('practice.session.actions.replay')"
      icon="pi pi-volume-up"
      rounded
      outlined
      :aria-label="t('practice.session.actions.replay')"
      @click="emit('replay')"
    />
    <Button
      v-if="canReveal"
      v-tooltip.bottom="t('practice.session.actions.reveal')"
      icon="pi pi-eye"
      rounded
      outlined
      severity="secondary"
      :aria-label="t('practice.session.actions.reveal')"
      @click="emit('reveal')"
    />
  </div>
</template>

<style scoped>
.word-step-tools {
  display: inline-flex;
  gap: 0.6rem;
}
</style>
