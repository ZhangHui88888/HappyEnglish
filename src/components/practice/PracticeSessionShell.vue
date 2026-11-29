<script setup lang="ts">
/**
 * Frame of every practice session: a bar with the exit button, the title and the session's
 * actions, a progress bar, the content and an optional footer. `immersive` turns it into a
 * full-window overlay above the app shell (with browser fullscreen when allowed); Esc and
 * leaving the browser fullscreen turn it off again through `update:immersive`, so bind it
 * with `v-model:immersive`. `pinnedBar` keeps the bar and the progress in view: the shell is as
 * tall as its container and only the content scrolls (a long list that follows the audio).
 */
import { computed, toRef } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { useImmersiveMode } from 'src/composables/practice/sessions/useImmersiveMode';

const props = withDefaults(
  defineProps<{
    title: string;
    /** Share of the session done, 0–1. */
    progress: number;
    /** Shown beside the bar and read out as its value, for example "12 / 50". */
    progressLabel?: string | undefined;
    /** Rest of the title ("Marking · Review"): stays visible when a long title is cut short. */
    titleDetail?: string | undefined;
    immersive?: boolean | undefined;
    pinnedBar?: boolean | undefined;
  }>(),
  { progressLabel: '', titleDetail: '', immersive: false, pinnedBar: false },
);

const emit = defineEmits<{ exit: []; 'update:immersive': [value: boolean] }>();

const { t } = useI18n();

const percent = computed(() => {
  const share = Number.isFinite(props.progress) ? Math.min(Math.max(props.progress, 0), 1) : 0;
  return Math.round(share * 100);
});
const fillStyle = computed(() => ({ width: `${String(percent.value)}%` }));
const valueText = computed(() => props.progressLabel || undefined);
const TITLE_SEPARATOR = ' · ';
const fullTitle = computed(() =>
  [props.title, props.titleDetail].filter((part) => part !== '').join(TITLE_SEPARATOR),
);
const detailText = computed(() =>
  props.title === '' ? props.titleDetail : `${TITLE_SEPARATOR}${props.titleDetail}`,
);

useImmersiveMode(toRef(props, 'immersive'), () => emit('update:immersive', false));
</script>

<template>
  <section
    class="practice-session-shell"
    :class="{
      'practice-session-shell--immersive': immersive,
      'practice-session-shell--pinned-bar': pinnedBar,
    }"
    :aria-label="fullTitle"
  >
    <header class="practice-session-shell__bar">
      <Button
        class="practice-session-shell__exit"
        icon="pi pi-times"
        text
        rounded
        severity="secondary"
        :aria-label="t('practice.common.actions.exit')"
        @click="emit('exit')"
      />
      <h1 class="practice-session-shell__title">
        <span class="practice-session-shell__title-main">{{ title }}</span>
        <span v-if="titleDetail" class="practice-session-shell__title-detail">{{
          detailText
        }}</span>
      </h1>
      <div v-if="$slots.actions" class="practice-session-shell__actions">
        <slot name="actions" />
      </div>
    </header>
    <div class="practice-session-shell__progress">
      <div
        class="practice-session-shell__track"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="percent"
        :aria-valuetext="valueText"
        :aria-label="t('practice.common.labels.progress')"
      >
        <div class="practice-session-shell__fill" :style="fillStyle" />
      </div>
      <span v-if="progressLabel" class="practice-session-shell__progress-label" aria-hidden="true">
        {{ progressLabel }}
      </span>
    </div>
    <div class="practice-session-shell__body">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="practice-session-shell__footer">
      <slot name="footer" />
    </footer>
  </section>
</template>

<style scoped>
.practice-session-shell {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: var(--ui-bg);
  color: rgb(var(--ui-ink));
}

.practice-session-shell--pinned-bar {
  height: 100%;
  min-height: 0;
}

.practice-session-shell--pinned-bar .practice-session-shell__body {
  padding-top: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* The top padding scrolls away with the content, so a sticky part sticks right under the bar. */
.practice-session-shell--pinned-bar .practice-session-shell__body::before {
  display: block;
  height: 1rem;
  content: '';
}

.practice-session-shell--immersive {
  position: fixed;
  inset: 0;
  /* Above the app shell (≤ 50), below PrimeVue overlays and dialogs (≥ 1000). */
  z-index: 900;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
    env(safe-area-inset-left);
  animation: practice-session-shell-enter 160ms ease-out;
}

@keyframes practice-session-shell-enter {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

.practice-session-shell__bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-panel);
}

.practice-session-shell__title {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}

.practice-session-shell__title-main {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.practice-session-shell__title-detail {
  flex: none;
  white-space: pre;
}

.practice-session-shell__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.25rem;
}

.practice-session-shell__progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 1rem 0;
}

.practice-session-shell__track {
  flex: 1 1 auto;
  height: 0.375rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--white-opacity-8);
}

.practice-session-shell__fill {
  height: 100%;
  border-radius: inherit;
  background: var(--ui-accent);
  transition: width 240ms ease;
}

.practice-session-shell__progress-label {
  flex: 0 0 auto;
  color: var(--ui-muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.practice-session-shell__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 1rem;
}

.practice-session-shell__footer {
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-panel);
}

/* Phones: tighter bar so the title keeps as much room as possible beside the actions. */
@media (max-width: 480px) {
  .practice-session-shell__bar {
    gap: 0.25rem;
    padding: 0.35rem 0.5rem;
  }

  .practice-session-shell__actions {
    gap: 0;
  }

  .practice-session-shell__footer {
    padding: 0.5rem 0.75rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .practice-session-shell--immersive {
    animation: none;
  }

  .practice-session-shell__fill {
    transition: none;
  }
}
</style>
