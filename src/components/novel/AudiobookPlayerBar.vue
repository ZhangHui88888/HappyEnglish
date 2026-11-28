<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  compact?: boolean;
  playing: boolean;
  preparing: boolean;
  progress: number;
  readySegments: number;
  totalSegments: number;
  canGenerate?: boolean;
  voiceId: string;
  playbackRate: number;
  continuous: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  play: [];
  toggle: [];
  previous: [];
  next: [];
  toggleContinuous: [];
  voiceChange: [voiceId: string];
  rateChange: [rate: number];
  generate: [];
}>();

const playbackRates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

const showGenerateButton = computed(
  () => !props.preparing && props.readySegments === 0 && props.canGenerate !== false,
);

const handlePrimary = (playing: boolean) => {
  if (playing) emit('toggle');
  else emit('play');
};
</script>

<template>
  <section
    class="audiobook-bar"
    :class="{ 'audiobook-bar--compact': compact }"
    aria-label="英文听书播放器"
  >
    <button type="button" title="上一句" aria-label="上一句" @click="$emit('previous')">
      <i class="pi pi-step-backward" />
    </button>
    <button
      type="button"
      class="audiobook-bar__primary"
      :title="
        preparing
          ? `正在生成 ${readySegments}/${totalSegments || '首段'} 段`
          : playing
            ? '暂停听书'
            : '播放听书'
      "
      :aria-label="preparing ? '正在准备听书' : playing ? '暂停听书' : '播放听书'"
      :disabled="preparing"
      @click="handlePrimary(playing)"
    >
      <i :class="preparing ? 'pi pi-spin pi-spinner' : playing ? 'pi pi-pause' : 'pi pi-play'" />
    </button>
    <button type="button" title="下一句" aria-label="下一句" @click="$emit('next')">
      <i class="pi pi-step-forward" />
    </button>
    <button
      v-if="showGenerateButton"
      type="button"
      class="audiobook-bar__generate"
      title="生成本章语音"
      aria-label="生成本章语音"
      @click="$emit('generate')"
    >
      <i class="pi pi-volume-up" aria-hidden="true" />
      <span>生成语音</span>
    </button>
    <div v-if="!compact" class="audiobook-bar__track" aria-hidden="true">
      <span :style="{ width: `${Math.round(progress * 100)}%` }" />
    </div>
    <span v-if="!compact" class="audiobook-bar__status">
      {{
        preparing
          ? `正在生成 ${readySegments}/${totalSegments || '首段'} 段…`
          : playing
            ? '播放中'
            : '点击播放生成听书'
      }}
    </span>
    <label class="audiobook-bar__voice">
      <i class="pi pi-headphones" />
      <select
        :value="voiceId"
        aria-label="听书声线"
        @change="$emit('voiceChange', ($event.target as HTMLSelectElement).value)"
      >
        <option value="bf_emma">Emma · 英式女声</option>
        <option value="bf_isabella">Isabella · 英式女声</option>
        <option value="af_sarah">Sarah · 美式女声</option>
      </select>
    </label>
    <label class="audiobook-bar__rate" title="播放语速">
      <i class="pi pi-clock" aria-hidden="true" />
      <select
        :value="playbackRate"
        aria-label="播放语速"
        @change="$emit('rateChange', Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-for="rate in playbackRates" :key="rate" :value="rate">{{ rate }}×</option>
      </select>
    </label>
    <button
      type="button"
      class="audiobook-bar__continuous"
      :class="{ 'audiobook-bar__continuous--active': continuous }"
      :title="continuous ? '关闭连续播放' : '开启连续播放'"
      :aria-label="continuous ? '关闭连续播放' : '开启连续播放'"
      :aria-pressed="continuous"
      @click="$emit('toggleContinuous')"
    >
      <i class="pi pi-refresh" aria-hidden="true" />
      <span v-if="!compact">连续</span>
    </button>
    <span v-if="error" class="audiobook-bar__error" :title="error" role="status">{{ error }}</span>
  </section>
</template>

<style scoped>
.audiobook-bar {
  position: sticky;
  top: 0.5rem;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0.5rem 0 1rem;
  padding: 0.45rem 0.65rem;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 10px;
  background: rgba(20, 27, 38, 0.92);
  backdrop-filter: blur(12px);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.2);
}
.audiobook-bar button {
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #f1f5f9;
  cursor: pointer;
}
.audiobook-bar button:hover,
.audiobook-bar button:focus-visible {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  outline: none;
}
.audiobook-bar button:disabled {
  cursor: wait;
  opacity: 0.65;
}
.audiobook-bar__generate {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  width: auto !important;
  padding: 0 0.6rem;
  border-radius: 999px !important;
  background: rgba(134, 239, 172, 0.16) !important;
  color: #bbf7d0 !important;
  font-size: 0.75rem;
  white-space: nowrap;
}
.audiobook-bar__generate:hover,
.audiobook-bar__generate:focus-visible {
  background: rgba(134, 239, 172, 0.28) !important;
}
.audiobook-bar__primary {
  background: rgba(134, 239, 172, 0.28) !important;
  color: #ffffff !important;
  box-shadow: 0 0 0 1px rgba(134, 239, 172, 0.45);
}
.audiobook-bar__track {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.22);
  overflow: hidden;
}
.audiobook-bar__track span {
  display: block;
  height: 100%;
  background: #86efac;
  transition: width 0.12s linear;
}
.audiobook-bar__voice {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  white-space: nowrap;
  color: #e2e8f0;
  font-size: 0.78rem;
}
.audiobook-bar__voice select {
  max-width: 9rem;
  border: 0;
  background: transparent;
  color: #f8fafc;
  font: inherit;
}
.audiobook-bar__voice option {
  color: #111827;
}
.audiobook-bar__status {
  flex-shrink: 0;
  color: #cbd5e1;
  font-size: 0.72rem;
  white-space: nowrap;
}
.audiobook-bar__continuous {
  width: auto !important;
  height: 1.8rem !important;
  padding: 0 0.45rem !important;
  border-radius: 6px !important;
  font-size: 0.72rem;
}
.audiobook-bar__rate {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 1.8rem;
  padding: 0 0.35rem;
  border-radius: 6px;
  color: #bbf7d0;
  background: rgba(134, 239, 172, 0.14);
  font-size: 0.72rem;
  font-weight: 700;
}
.audiobook-bar__rate select {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
}
.audiobook-bar__rate option {
  color: #111827;
}
.audiobook-bar__continuous--active {
  color: #bbf7d0 !important;
  background: rgba(134, 239, 172, 0.22) !important;
}
.audiobook-bar__error {
  max-width: 12rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #fca5a5;
  font-size: 0.75rem;
}

.audiobook-bar--compact {
  position: static;
  z-index: auto;
  gap: 0.25rem;
  margin: 0;
  padding: 0.25rem 0.375rem;
  border-color: var(--primary-opacity-20);
  border-radius: 999px;
  background: var(--primary-opacity-5);
  backdrop-filter: none;
  box-shadow: none;
}

.audiobook-bar--compact button {
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  width: 2rem;
  height: 2rem;
  color: var(--moon-opacity-80);
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.audiobook-bar--compact button:hover {
  background: var(--primary-opacity-15);
  color: var(--primary-opacity-100);
}

.audiobook-bar--compact button:focus-visible,
.audiobook-bar--compact select:focus-visible {
  outline: 2px solid var(--primary-opacity-100);
  outline-offset: 2px;
}

.audiobook-bar--compact .audiobook-bar__primary {
  background: var(--primary-opacity-100) !important;
  color: var(--color-text-on-primary, #fff) !important;
  box-shadow: 0 2px 6px var(--primary-opacity-20);
}

.audiobook-bar--compact .audiobook-bar__generate {
  width: auto !important;
  padding: 0 0.6rem;
  border-radius: 999px !important;
}

.audiobook-bar--compact .audiobook-bar__voice {
  padding: 0 0.375rem 0 0.625rem;
  margin-left: 0.125rem;
  border-left: 1px solid var(--primary-opacity-20);
  gap: 0.375rem;
  color: var(--moon-opacity-75);
  font-size: 0.8125rem;
}

.audiobook-bar--compact .audiobook-bar__voice select {
  max-width: 9rem;
  min-height: 2rem;
  cursor: pointer;
  color: var(--moon-opacity-90);
}

.audiobook-bar--compact .audiobook-bar__continuous {
  width: 2rem !important;
  height: 2rem !important;
  padding: 0 !important;
  border-radius: 50% !important;
}

.audiobook-bar--compact .audiobook-bar__rate {
  min-height: 2rem;
  padding: 0 0.45rem;
  border-radius: 999px;
  color: var(--primary-opacity-100);
  background: var(--primary-opacity-10);
}

.audiobook-bar--compact .audiobook-bar__continuous--active {
  color: var(--primary-opacity-100) !important;
  background: var(--primary-opacity-15) !important;
}

.audiobook-bar--compact .audiobook-bar__error {
  max-width: 8rem;
  color: #f87171;
  font-size: 0.9rem;
}

@media (prefers-reduced-motion: reduce) {
  .audiobook-bar--compact button {
    transition: none;
  }
}
</style>
