<script setup lang="ts">
/**
 * Layer over a typing board while the run stands: the game's start card (rules + Start), the
 * pause card (Resume / Finish) or, when the input lost focus, one large "click to keep typing"
 * button. Not a dialog: Escape must keep working while a card's button has the focus.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { RAIN_RULES } from 'src/services/practice/typing/word-rain-rules';

const props = defineProps<{ variant: 'start' | 'paused' | 'focus' }>();
const emit = defineEmits<{ continue: []; finish: [] }>();

const { t } = useI18n();
const actions = ref<HTMLElement | null>(null);

const card = computed(() =>
  props.variant === 'start'
    ? {
        title: t('practice.typing.modes.game'),
        text: t('practice.typing.game.rules', {
          lives: RAIN_RULES.lives,
          words: RAIN_RULES.wordsPerLevel,
        }),
        action: t('practice.common.actions.start'),
      }
    : {
        title: t('practice.typing.session.paused'),
        text: t('practice.typing.session.pausedHint'),
        action: t('practice.typing.session.resume'),
      },
);

/** The card's main button takes the focus, so Enter starts or resumes right away. */
onMounted(() => actions.value?.querySelector('button')?.focus());
</script>

<template>
  <button
    v-if="variant === 'focus'"
    type="button"
    class="typing-overlay typing-overlay--focus"
    @click="emit('continue')"
  >
    <i class="pi pi-pencil" aria-hidden="true" />
    <span>{{ t('practice.typing.session.focusHint') }}</span>
  </button>
  <div v-else class="typing-overlay" role="group" :aria-label="card.title">
    <div class="typing-overlay__card">
      <h2 class="typing-overlay__title">{{ card.title }}</h2>
      <p class="typing-overlay__text">{{ card.text }}</p>
      <div ref="actions" class="typing-overlay__actions">
        <Button :label="card.action" icon="pi pi-play" @click="emit('continue')" />
        <Button
          v-if="variant === 'paused'"
          :label="t('practice.typing.session.finish')"
          icon="pi pi-flag"
          severity="secondary"
          outlined
          @click="emit('finish')"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.typing-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  border-radius: inherit;
  background: var(--white-opacity-6);
  backdrop-filter: blur(4px);
}

.typing-overlay--focus {
  flex-direction: column;
  gap: 0.5rem;
  width: 100%;
  border: 0;
  color: rgb(var(--ui-ink));
  font: inherit;
  font-size: 1rem;
  cursor: pointer;
}

.typing-overlay--focus:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: -4px;
}

.typing-overlay__card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 30rem;
  padding: 1.25rem 1.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 14px;
  background: var(--ui-card);
  box-shadow: var(--ui-shadow);
  text-align: center;
}

.typing-overlay__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 650;
}

.typing-overlay__text {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.9rem;
  line-height: 1.55;
}

.typing-overlay__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
</style>
