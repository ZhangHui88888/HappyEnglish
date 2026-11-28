<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSettingsStore } from 'src/stores/settings';
import {
  APP_LOCALES,
  APP_LOCALE_LABELS,
  DEFAULT_APP_LOCALE,
  type AppLocale,
} from 'src/constants/languages';

const { t } = useI18n();
const settingsStore = useSettingsStore();

const appLocale = computed(() => settingsStore.settings.appLocale ?? DEFAULT_APP_LOCALE);
const updateAppLocale = (event: Event) => {
  void settingsStore.updateSettings({
    appLocale: (event.target as HTMLSelectElement).value as AppLocale,
  });
};
</script>

<template>
  <section class="language-settings" aria-labelledby="language-heading">
    <header class="language-heading">
      <span class="language-kicker">{{ t('languageSettings.title') }}</span>
      <h2 id="language-heading">{{ t('languageSettings.title') }}</h2>
      <p>{{ t('languageSettings.interfaceLanguageDesc') }}</p>
    </header>

    <div class="language-card">
      <label for="app-locale">{{ t('languageSettings.interfaceLanguage') }}</label>
      <p>{{ t('languageSettings.interfaceLanguageDesc') }}</p>
      <select id="app-locale" :value="appLocale" @change="updateAppLocale">
        <option v-for="locale in APP_LOCALES" :key="locale" :value="locale">
          {{ APP_LOCALE_LABELS[locale] }}
        </option>
      </select>
    </div>
  </section>
</template>

<style scoped>
.language-settings {
  width: min(100%, 48rem);
  margin: 0 auto;
  padding: 0.5rem 0 2rem;
  color: var(--moon-opacity-90);
}
.language-heading {
  margin-bottom: 1.5rem;
}
.language-kicker {
  display: block;
  margin-bottom: 0.35rem;
  color: var(--accent-silver);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.18em;
}
.language-heading h2 {
  margin: 0;
  color: var(--moon-opacity-100);
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 1.5rem;
}
.language-heading p,
.language-card > p {
  margin: 0.55rem 0 0;
  color: var(--moon-opacity-60);
  font-size: 0.9rem;
  line-height: 1.55;
}
.language-card {
  margin-top: 1rem;
  padding: 1.1rem;
  border: 1px solid var(--white-opacity-10);
  border-radius: 14px;
  background: var(--white-opacity-3);
}
.language-card > label,
.translation-card-heading > label {
  color: var(--moon-opacity-100);
  font-weight: 700;
}
select {
  width: 100%;
  margin-top: 0.8rem;
  padding: 0.68rem 0.75rem;
  border: 1px solid var(--white-opacity-20);
  border-radius: 8px;
  background: var(--dark-opacity-70);
  color: var(--moon-opacity-100);
  font: inherit;
}
</style>
