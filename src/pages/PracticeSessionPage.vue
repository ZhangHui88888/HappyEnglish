<script setup lang="ts">
/**
 * Immersive practice sessions (`/practice/session/:kind`). One responsive tree on every device:
 * session state lives in the run registry, so a layout switch never loses progress.
 */
import { computed, defineAsyncComponent, watchEffect, type Component } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ConfirmDialog from 'primevue/confirmdialog';

type SessionKind = 'words' | 'listening' | 'typing' | 'vocab-test' | 'drill';

const SESSION_VIEWS: Record<SessionKind, Component> = {
  words: defineAsyncComponent(() => import('./practice-session/words/WordSessionView.vue')),
  listening: defineAsyncComponent(
    () => import('./practice-session/listening/ListeningSessionView.vue'),
  ),
  typing: defineAsyncComponent(() => import('./practice-session/typing/TypingSessionView.vue')),
  'vocab-test': defineAsyncComponent(
    () => import('./practice-session/vocab-test/VocabTestSessionView.vue'),
  ),
  drill: defineAsyncComponent(() => import('./practice-session/drill/DrillSessionView.vue')),
};

const route = useRoute();
const router = useRouter();

const kind = computed<SessionKind | undefined>(() => {
  const raw = route.params.kind;
  return typeof raw === 'string' && raw in SESSION_VIEWS ? (raw as SessionKind) : undefined;
});

const sessionView = computed(() => (kind.value ? SESSION_VIEWS[kind.value] : undefined));

watchEffect(() => {
  if (!kind.value) void router.replace('/practice');
});
</script>

<template>
  <div class="practice-session-page">
    <component :is="sessionView" v-if="sessionView" :key="route.fullPath" />
  </div>
  <ConfirmDialog group="practice" />
</template>

<style scoped>
.practice-session-page {
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  background: var(--ui-bg);
  color: rgb(var(--ui-ink));
}
</style>
