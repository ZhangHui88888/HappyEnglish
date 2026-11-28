<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { computed } from 'vue';
import { useSettingsStore } from 'src/stores/settings';
import { DEFAULT_APPEARANCE_THEME, type AppearanceTheme } from 'src/services/appearance-theme';

const settingsStore = useSettingsStore();

const selectedTheme = computed<AppearanceTheme>(
  () => settingsStore.settings.appearanceTheme ?? DEFAULT_APPEARANCE_THEME,
);

const chooseTheme = (theme: AppearanceTheme) => {
  if (theme === selectedTheme.value) return;
  void settingsStore.updateSettings({ appearanceTheme: theme });
};

const themes = computed<
  Array<{
    id: AppearanceTheme;
    name: string;
    description: string;
    sample: string;
  }>
>(() => [
  {
    id: 'book',
    name: t('workbench.paperTheme'),
    description: t('workbench.paperDescription'),
    sample: t('workbench.paperSample'),
  },
  {
    id: 'moonlit',
    name: t('workbench.nightTheme'),
    description: t('workbench.nightDescription'),
    sample: t('workbench.nightSample'),
  },
]);
</script>

<template>
  <section class="appearance-settings" aria-labelledby="appearance-heading">
    <header class="appearance-heading">
      <span class="appearance-kicker">{{ t('workbench.appearance') }}</span>
      <h2 id="appearance-heading">{{ t('workbench.appearance') }}</h2>
      <p>{{ t('workbench.appearanceHint') }}</p>
    </header>

    <div class="appearance-options" role="radiogroup" :aria-label="t('workbench.theme')">
      <button
        v-for="theme in themes"
        :key="theme.id"
        type="button"
        class="appearance-option"
        :class="[
          `appearance-option--${theme.id}`,
          { 'appearance-option--selected': selectedTheme === theme.id },
        ]"
        role="radio"
        :aria-checked="selectedTheme === theme.id"
        @click="chooseTheme(theme.id)"
      >
        <span class="appearance-preview" aria-hidden="true">
          <span class="appearance-preview-spine" />
          <span class="appearance-preview-page">
            <span class="appearance-preview-title">{{ t('workbench.sampleChapter') }}</span>
            <span class="appearance-preview-line" />
            <span class="appearance-preview-copy">{{ theme.sample }}</span>
            <span class="appearance-preview-line appearance-preview-line--short" />
          </span>
        </span>
        <span class="appearance-option-copy">
          <span class="appearance-option-title">
            {{ theme.name }}
            <i
              v-if="selectedTheme === theme.id"
              class="pi pi-check-circle"
              :aria-label="t('workbench.selected')"
            />
          </span>
          <span class="appearance-option-description">{{ theme.description }}</span>
        </span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.appearance-settings {
  width: min(100%, 54rem);
  margin: 0 auto;
  padding: 0.5rem 0 2rem;
  color: var(--moon-opacity-90);
}

.appearance-heading {
  margin-bottom: 1.5rem;
}

.appearance-kicker {
  display: block;
  margin-bottom: 0.35rem;
  color: var(--accent-silver);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.18em;
}

.appearance-heading h2 {
  margin: 0;
  color: var(--moon-opacity-100);
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 1.5rem;
}

.appearance-heading p {
  margin: 0.55rem 0 0;
  color: var(--moon-opacity-60);
  font-size: 0.9rem;
}

.appearance-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.appearance-option {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 0.85rem;
  border: 1px solid var(--white-opacity-10);
  border-radius: 14px;
  background: var(--white-opacity-3);
  color: inherit;
  cursor: pointer;
  text-align: left;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease,
    transform 160ms ease;
}

.appearance-option:hover {
  border-color: var(--primary-opacity-50);
  transform: translateY(-2px);
}

.appearance-option--selected {
  border-color: var(--primary-opacity-80);
  box-shadow: 0 0 0 2px var(--primary-opacity-15);
}

.appearance-preview {
  display: flex;
  min-height: 11rem;
  overflow: hidden;
  border-radius: 8px;
}

.appearance-preview-spine {
  width: 0.8rem;
  flex-shrink: 0;
}

.appearance-preview-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1.35rem 1.2rem;
}

.appearance-preview-title {
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 1rem;
  font-weight: 700;
}

.appearance-preview-copy {
  min-height: 2.8rem;
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 0.78rem;
  line-height: 1.75;
}

.appearance-preview-line {
  width: 100%;
  height: 1px;
}

.appearance-preview-line--short {
  width: 62%;
}

.appearance-option--book .appearance-preview {
  border: 1px solid #cdb98c;
  box-shadow: 0 10px 20px rgba(67, 46, 25, 0.16);
}

.appearance-option--book .appearance-preview-spine {
  background: linear-gradient(90deg, #4e2f1f, #7e5132 44%, #3b2217);
}

.appearance-option--book .appearance-preview-page {
  background: linear-gradient(105deg, #e8d7b1, #fff9e9 15%, #f3e4c4);
  color: #4a301e;
}

.appearance-option--book .appearance-preview-line {
  background: rgba(96, 64, 37, 0.3);
}

.appearance-option--moonlit .appearance-preview {
  border: 1px solid rgba(186, 201, 219, 0.22);
  background: #0f1114;
}

.appearance-option--moonlit .appearance-preview-spine {
  background: linear-gradient(90deg, #0a0c0f, #2c3b50, #12161e);
}

.appearance-option--moonlit .appearance-preview-page {
  background: radial-gradient(circle at top, rgba(109, 136, 168, 0.28), transparent 65%), #171b22;
  color: #f7f4ec;
}

.appearance-option--moonlit .appearance-preview-line {
  background: rgba(247, 244, 236, 0.22);
}

.appearance-option-copy {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.appearance-option-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--moon-opacity-100);
  font-size: 1rem;
  font-weight: 700;
}

.appearance-option-title .pi {
  color: var(--accent-silver);
}

.appearance-option-description {
  color: var(--moon-opacity-60);
  font-size: 0.82rem;
  line-height: 1.55;
}

@media (max-width: 640px) {
  .appearance-options {
    grid-template-columns: 1fr;
  }

  .appearance-preview {
    min-height: 9rem;
  }
}
</style>
