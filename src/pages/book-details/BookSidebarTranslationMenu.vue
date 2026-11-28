<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
/**
 * 书籍详情侧栏 · 翻译主功能区。
 *
 * 批量翻译、翻译设置和批次进度属于同一信息组，避免把核心操作藏在目录工具或
 * 通用设置中。
 */
import { injectBookDetailsPage } from 'src/composables/book-details/useBookDetailsPage';
import BookBulkTranslationStatus from './BookBulkTranslationStatus.vue';

const ctx = injectBookDetailsPage();
</script>

<template>
  <section class="sidebar-section translation-menu">
    <span class="translation-menu__eyebrow">{{ t('workbench.translation') }}</span>

    <div class="translation-menu__items">
      <button
        type="button"
        class="translation-menu__item translation-menu__item--primary"
        @click="ctx.openBulkTranslationDialog"
      >
        <span class="translation-menu__icon translation-menu__icon--primary">
          <i class="pi pi-sparkles" aria-hidden="true" />
        </span>
        <span class="translation-menu__copy">
          <strong>{{ t('workbench.bulkTranslation') }}</strong>
          <small>{{ t('workbench.bulkHint') }}</small>
        </span>
        <i class="pi pi-chevron-right translation-menu__chevron" aria-hidden="true" />
      </button>

      <button
        type="button"
        class="translation-menu__item"
        :class="{
          'translation-menu__item--selected': ctx.selectedSettingMenu.value === 'translation',
        }"
        @click="ctx.navigateToTranslationSetting"
      >
        <span class="translation-menu__icon">
          <i class="pi pi-sliders-h" aria-hidden="true" />
        </span>
        <span class="translation-menu__copy">
          <strong>{{ t('workbench.translationSettings') }}</strong>
          <small>{{ t('workbench.translationHint') }}</small>
        </span>
        <i class="pi pi-chevron-right translation-menu__chevron" aria-hidden="true" />
      </button>
    </div>

    <BookBulkTranslationStatus />

    <div class="translation-menu__separator" />
  </section>
</template>

<style scoped>
.translation-menu {
  flex-shrink: 0;
  padding: 0 0.5rem 0.25rem;
}

.translation-menu__eyebrow {
  display: block;
  padding: 0.7rem 0.4rem 0.35rem;
  color: var(--accent-opacity-42);
  font-family:
    'Noto Sans SC',
    'PingFang SC',
    -apple-system,
    sans-serif;
  font-size: 0.56rem;
  font-weight: 600;
  letter-spacing: 0.22em;
}

.translation-menu__items {
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.translation-menu__item {
  display: flex;
  width: 100%;
  min-height: 2.9rem;
  align-items: center;
  gap: 0.65rem;
  padding: 0.48rem 0.65rem;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--moon-50-opacity-72);
  cursor: pointer;
  font-family: inherit;
  text-align: left;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;
}

.translation-menu__item:hover {
  background: var(--white-opacity-5);
  color: var(--moon-50-opacity-100);
}

.translation-menu__item--primary {
  border-color: var(--primary-opacity-22);
  background: linear-gradient(135deg, var(--primary-opacity-14), var(--white-opacity-3));
  color: var(--moon-50-opacity-100);
}

.translation-menu__item--primary:hover {
  border-color: var(--primary-opacity-35);
  background: linear-gradient(135deg, var(--primary-opacity-20), var(--white-opacity-5));
}

.translation-menu__item--selected {
  background: var(--tsukuyomi-opacity-20);
  color: var(--moon-50-opacity-100);
}

.translation-menu__icon {
  display: grid;
  width: 1.8rem;
  height: 1.8rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: 7px;
  background: var(--white-opacity-5);
  color: var(--moon-50-opacity-62);
}

.translation-menu__icon--primary {
  background: var(--primary-opacity-16);
  color: var(--tsukuyomi-300);
}

.translation-menu__copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 0.08rem;
}

.translation-menu__copy strong {
  font-size: 0.8rem;
  font-weight: 600;
}

.translation-menu__copy small {
  overflow: hidden;
  color: var(--moon-50-opacity-48);
  font-size: 0.64rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.translation-menu__chevron {
  color: var(--moon-50-opacity-35);
  font-size: 0.68rem;
}

.translation-menu__separator {
  height: 1px;
  margin: 0.5rem 0.5rem 0;
  background: var(--white-opacity-6);
}

.translation-menu :deep(.bulk-status) {
  margin: 0.45rem 0 0;
}
</style>
