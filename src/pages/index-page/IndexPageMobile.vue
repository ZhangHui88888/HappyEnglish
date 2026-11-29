<script setup lang="ts">
import { formatDate, formatCount } from 'src/i18n/formatters';
import { useI18n } from 'vue-i18n';
const { t, locale } = useI18n();
import { computed } from 'vue';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import Skeleton from 'primevue/skeleton';
import { useRouter } from 'vue-router';
import PracticeReviewCard from 'src/components/practice/PracticeReviewCard.vue';
import { injectIndexPage } from 'src/composables/index-page/useIndexPage';

const ctx = injectIndexPage();
const router = useRouter();
const openPractice = () => void router.push('/practice');

// 列表状态显隐：吸收模板内的 && / || / 比较
const hasRecent = computed(() => ctx.recentBooks.value.length > 0);
const isEmptyState = computed(() => ctx.booksStore.isLoaded && ctx.booksStore.books.length === 0);
const isLoadingState = computed(() => ctx.booksStore.isLoading || !ctx.booksStore.isLoaded);
const greetingSub = computed(() =>
  ctx.continueReadingBook.value
    ? t('workbench.resumeBook', { title: ctx.continueReadingBook.value.title })
    : t('workbench.uploadHint'),
);
</script>

<template>
  <div class="mobile-home w-full h-full overflow-y-auto">
    <!-- 问候语（品牌标识已在顶栏，这里不再重复） -->
    <section class="mh-greeting">
      <h1 class="mh-greeting-title">
        <span class="mh-greeting-name">{{ t('workbench.welcome') }}</span>
      </h1>
      <p class="mh-greeting-sub">
        {{ greetingSub }}
      </p>
    </section>

    <!-- 继续翻译 Hero -->
    <section v-if="ctx.continueReadingBook.value" class="mh-section">
      <div
        class="mh-cta"
        role="button"
        @click="ctx.navigateToBookDetails(ctx.continueReadingBook.value)"
      >
        <div class="mh-cta-cover">
          <img
            :src="ctx.getCoverUrl(ctx.continueReadingBook.value)"
            :alt="ctx.continueReadingBook.value.title"
            loading="lazy"
          />
          <div class="mh-cta-cover-overlay" />
        </div>
        <div class="mh-cta-body">
          <div class="mh-cta-kicker">{{ t('workbench.continueTranslation') }}</div>
          <div class="mh-cta-title">{{ ctx.continueReadingBook.value.title }}</div>
          <div v-if="ctx.continueReadingBook.value.author" class="mh-cta-author">
            {{ ctx.continueReadingBook.value.author }}
          </div>
          <div class="mh-cta-meta">
            <span>{{
              t('workbench.chapterCount', {
                count: ctx.getTotalChapters(ctx.continueReadingBook.value),
              })
            }}</span>
            <span class="mh-dot">·</span>
            <span>{{
              t('workbench.updated', {
                date: formatDate(ctx.continueReadingBook.value.lastEdited, locale),
              })
            }}</span>
          </div>
        </div>
        <i class="pi pi-arrow-right mh-cta-arrow" aria-hidden="true" />
      </div>
    </section>

    <!-- 练习：今日复习，一步直达 -->
    <section class="mh-section">
      <header class="mh-section-head">
        <span class="mh-section-title">{{ t('workbench.practice') }}</span>
        <button class="mh-section-link" @click="openPractice">
          {{ t('workbench.viewAll') }}<i class="pi pi-arrow-right" aria-hidden="true" />
        </button>
      </header>
      <PracticeReviewCard />
    </section>

    <!-- 书库统计：一行四项 -->
    <section class="mh-section">
      <div class="mh-stats-grid">
        <div class="mh-stat-card">
          <div class="mh-stat-head">
            <span class="mh-stat-label">{{ t('workbench.book') }}</span>
          </div>
          <div class="mh-stat-value">{{ ctx.totalBooks.value }}</div>
        </div>
        <div class="mh-stat-card">
          <div class="mh-stat-head">
            <span class="mh-stat-label">{{ t('workbench.chapters') }}</span>
          </div>
          <div class="mh-stat-value">{{ ctx.totalChapters.value }}</div>
        </div>
        <div class="mh-stat-card">
          <div class="mh-stat-head">
            <span class="mh-stat-label">{{ t('workbench.words') }}</span>
          </div>
          <div class="mh-stat-value">{{ formatCount(ctx.totalWords.value, locale) }}</div>
        </div>
        <div class="mh-stat-card">
          <div class="mh-stat-head">
            <span class="mh-stat-label">{{ t('workbench.starred') }}</span>
          </div>
          <div class="mh-stat-value">{{ ctx.starredBooks.value }}</div>
        </div>
      </div>
    </section>

    <!-- 最近编辑 -->
    <section v-if="hasRecent" class="mh-section">
      <header class="mh-section-head">
        <span class="mh-section-title">{{ t('workbench.recent') }}</span>
        <button class="mh-section-link" @click="ctx.navigateToBooks">
          {{ t('workbench.viewAll') }}<i class="pi pi-arrow-right" aria-hidden="true" />
        </button>
      </header>
      <div class="mh-recent-grid">
        <div
          v-for="book in ctx.recentBooks.value.slice(0, 3)"
          :key="book.id"
          class="mh-recent-card"
          role="button"
          @click="ctx.navigateToBookDetails(book)"
        >
          <div class="mh-recent-cover">
            <img :src="ctx.getCoverUrl(book)" :alt="book.title" loading="lazy" />
            <i v-if="book.starred" class="pi pi-star-fill mh-recent-star" aria-hidden="true" />
          </div>
          <div class="mh-recent-title">{{ book.title }}</div>
          <div v-if="ctx.isLoadingCharCount(book)" class="mh-recent-meta">
            <Skeleton width="36px" height="10px" />
          </div>
          <div v-else class="mh-recent-meta">
            {{ formatCount(ctx.getTotalWords(book), locale) }} {{ t('workbench.words') }}
          </div>
        </div>
      </div>
    </section>

    <!-- 快速操作 -->
    <section class="mh-section mh-section--last">
      <header class="mh-section-head">
        <span class="mh-section-title">{{ t('workbench.quickActions') }}</span>
      </header>
      <div class="mh-actions-grid">
        <Button
          :label="t('workbench.uploadTxt')"
          icon="pi pi-file-arrow-up"
          class="p-button-primary mh-action-btn"
          @click="ctx.addBook"
        />
      </div>
    </section>

    <!-- 空状态 -->
    <div v-if="isEmptyState" class="mh-empty">
      <i class="pi pi-book mh-empty-icon" aria-hidden="true" />
      <div class="mh-empty-title">{{ t('workbench.noBooks') }}</div>
      <div class="mh-empty-sub">{{ t('workbench.uploadHint') }}</div>
    </div>

    <!-- 加载状态 -->
    <div v-else-if="isLoadingState" class="mh-loading">
      <ProgressSpinner
        style="width: 36px; height: 36px"
        stroke-width="4"
        animation-duration=".8s"
        :aria-label="t('workbench.loading')"
      />
      <span>{{ t('workbench.loading') }}</span>
    </div>
  </div>
</template>

<style scoped>
.mobile-home {
  padding: 8px 0 32px;
  font-family:
    'Noto Sans SC',
    'PingFang SC',
    -apple-system,
    sans-serif;
}

.mh-greeting {
  padding: 12px 20px 4px;
}

.mh-greeting-title {
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 24px;
  font-weight: 600;
  color: var(--moon-50-opacity-100);
  letter-spacing: -0.01em;
  line-height: 1.3;
  margin: 0;
}

.mh-greeting-name {
  color: var(--tsukuyomi-300); /* token: tsukuyomi-300 */
}

.mh-greeting-sub {
  font-size: 13px;
  color: var(--moon-50-opacity-70);
  margin-top: 4px;
  line-height: 1.6;
}

.mh-section {
  padding: 16px 20px 0;
}

.mh-section--last {
  padding-bottom: 8px;
}

.mh-section-head {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}

.mh-section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--moon-50-opacity-100);
}

.mh-section-link {
  margin: -8px -2px -8px auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 4px 2px;
  font-size: 12px;
  font-weight: 500;
  color: var(--tsukuyomi-300); /* token: tsukuyomi-300 */
  background: transparent;
  border: none;
  cursor: pointer;
}

.mh-section-link i {
  font-size: 10px;
}

.mh-cta {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 14px;
  background: linear-gradient(135deg, var(--tsukuyomi-opacity-18), var(--tsukuyomi-opacity-4));
  /* gradient stop 2: tsukuyomi-500 @ 4% — not tokenized */
  border: 1px solid var(--tsukuyomi-opacity-35); /* token: tsukuyomi-500 @ 35% — not tokenized */
  border-radius: 14px;
  box-shadow: 0 2px 8px var(--tsukuyomi-opacity-30);
  cursor: pointer;
  transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1);
}

.mh-cta:active {
  transform: scale(0.99);
}

.mh-cta-cover {
  position: relative;
  width: 44px;
  height: 58px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  background: var(--night-300); /* token: night-300 */
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.mh-cta-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.mh-cta-cover-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 40%, rgba(0, 0, 0, 0.45) 100%);
}

.mh-cta-body {
  flex: 1;
  min-width: 0;
}

.mh-cta-kicker {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--tsukuyomi-200); /* token: tsukuyomi-200 */
}

.mh-cta-title {
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 15px;
  font-weight: 600;
  color: var(--moon-50-opacity-100);
  margin-top: 3px;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mh-cta-author {
  font-size: 11px;
  color: var(--moon-50-opacity-60);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mh-cta-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--moon-50-opacity-55);
}

.mh-dot {
  opacity: 0.5;
}

.mh-cta-arrow {
  color: var(--tsukuyomi-300); /* token: tsukuyomi-300 */
  font-size: 14px;
  flex-shrink: 0;
}

.mh-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--white-opacity-4);
  border: 1px solid var(--white-opacity-8);
  border-radius: 12px;
  padding: 10px 4px;
}

.mh-stat-card {
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  gap: 3px;
  min-width: 0;
  padding: 0 6px;
}

.mh-stat-card + .mh-stat-card {
  border-left: 1px solid var(--white-opacity-8);
}

.mh-stat-head {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  max-width: 100%;
}

.mh-stat-label {
  overflow: hidden;
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--moon-50-opacity-60);
}

.mh-stat-value {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: 'Noto Serif JP', 'Songti SC', serif;
  font-size: 17px;
  font-weight: 700;
  color: var(--moon-50-opacity-100);
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.mh-recent-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.mh-recent-card {
  cursor: pointer;
  min-width: 0;
}

.mh-recent-cover {
  position: relative;
  aspect-ratio: 2 / 3;
  border-radius: 8px;
  overflow: hidden;
  background: var(--night-300); /* token: night-300 */
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.mh-recent-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.mh-recent-star {
  position: absolute;
  top: 6px;
  right: 6px;
  color: var(--color-warning);
  font-size: 11px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

.mh-recent-title {
  font-size: 11px;
  font-weight: 500;
  color: var(--moon-50-opacity-90);
  margin-top: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mh-recent-meta {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--moon-50-opacity-55);
  margin-top: 2px;
}

.mh-actions-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.mh-action-btn {
  width: 100%;
  height: 44px;
}

.mh-empty,
.mh-loading {
  padding: 32px 20px;
  text-align: center;
  color: var(--moon-50-opacity-60);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.mh-empty-icon {
  font-size: 42px;
  color: var(--moon-50-opacity-25); /* token: moon-50 @ 25% — not tokenized */
}

.mh-empty-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--moon-50-opacity-85);
}

.mh-empty-sub {
  font-size: 13px;
  color: var(--moon-50-opacity-55);
}
</style>
