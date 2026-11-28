<script setup lang="ts">
/** 连接书籍详情上下文与通用批量翻译状态卡，供桌面和手机入口复用。 */
import BulkTranslationStatusCard from 'src/components/novel/BulkTranslationStatusCard.vue';
import { injectBookDetailsPage } from 'src/composables/book-details/useBookDetailsPage';

const ctx = injectBookDetailsPage();
</script>

<template>
  <BulkTranslationStatusCard
    v-if="ctx.bulkTranslationJob.value"
    :job="ctx.bulkTranslationJob.value"
    :progress-percent="ctx.bulkTranslationProgressPercent.value"
    :finished-count="ctx.bulkTranslationFinishedCount.value"
    :completed-count="ctx.bulkTranslationCompletedCount.value"
    :skipped-count="ctx.bulkTranslationSkippedCount.value"
    :failed-count="ctx.bulkTranslationFailedCount.value"
    @pause="ctx.pauseBulkTranslation"
    @resume="ctx.resumeBulkTranslation"
    @cancel="ctx.cancelBulkTranslation"
    @retry="ctx.retryFailedBulkTranslations"
    @dismiss="ctx.dismissBulkTranslation"
  />
</template>
