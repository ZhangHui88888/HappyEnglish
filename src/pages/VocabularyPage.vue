<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import { LearningApi } from 'src/services/learning-api';
import type { VocabularyEntry } from 'src/models/learning';
import { useVocabularyStore } from 'src/stores/vocabulary';

const vocabulary = useVocabularyStore();
const entries = ref<VocabularyEntry[]>([]);
const loading = ref(false);
const error = ref('');
const query = ref('');
const group = ref<'learning' | 'mastered'>('learning');
const page = ref(1);
const pageSize = 40;
const masteredCount = computed(
  () => entries.value.filter((entry) => vocabulary.isMastered(entry.id)).length,
);
const masteryPercent = computed(() =>
  entries.value.length ? Math.round((masteredCount.value / entries.value.length) * 100) : 0,
);
const filtered = computed(() => {
  const search = query.value.trim().toLowerCase();
  return entries.value.filter(
    (entry) =>
      vocabulary.isMastered(entry.id) === (group.value === 'mastered') &&
      (!search ||
        entry.headword.toLowerCase().includes(search) ||
        entry.definitionZh.includes(search)),
  );
});
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const visibleEntries = computed(() =>
  filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize),
);
watch([query, group], () => {
  page.value = 1;
});
watch(pages, (count) => {
  page.value = Math.min(page.value, count);
});
const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    entries.value = (await LearningApi.getIeltsVocabulary()).entries;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '词库加载失败';
  } finally {
    loading.value = false;
  }
};
onMounted(load);
</script>

<template>
  <main class="vocabulary-page">
    <header class="vocabulary-heading">
      <div>
        <span class="vocabulary-eyebrow">MY VOCABULARY</span>
        <h1>我的词库</h1>
        <p>把阅读中遇到的每个单词，慢慢变成你的积累。</p>
      </div>
      <div class="vocabulary-total">
        <strong>{{ entries.length.toLocaleString() }}</strong
        ><span>收录词汇</span>
      </div>
    </header>
    <section class="vocabulary-overview" aria-label="学习进度">
      <div>
        <i class="pi pi-book" aria-hidden="true" /><span>待学习</span
        ><strong>{{ (entries.length - masteredCount).toLocaleString() }}</strong>
      </div>
      <div>
        <i class="pi pi-check-circle" aria-hidden="true" /><span>已掌握</span
        ><strong>{{ masteredCount.toLocaleString() }}</strong>
      </div>
      <div class="vocabulary-progress">
        <span
          >掌握进度 <b>{{ masteryPercent }}%</b></span
        ><progress
          :value="masteredCount"
          :max="entries.length || 1"
          aria-label="词汇掌握进度"
        /><small>每认识一个词，阅读就轻松一点。</small>
      </div>
    </section>
    <section class="vocabulary-options" aria-label="高亮词库">
      <div>
        <h2>阅读词库</h2>
        <p>选择参与高亮的词库，已掌握的词汇会自动略过。</p>
      </div>
      <label class="vocabulary-collection" :class="{ 'is-selected': vocabulary.ieltsEnabled }"
        ><span class="vocabulary-badge">IELTS</span
        ><span
          ><strong>雅思词汇</strong
          ><small>{{ entries.length.toLocaleString() }} 个词汇</small></span
        ><input v-model="vocabulary.ieltsEnabled" type="checkbox" aria-label="选择雅思词库"
      /></label>
    </section>
    <p v-if="vocabulary.storageError" role="alert">{{ vocabulary.storageError }}</p>
    <div class="vocabulary-toolbar">
      <div class="vocabulary-groups" role="group" aria-label="学习状态">
        <Button
          :outlined="group !== 'learning'"
          :aria-pressed="group === 'learning'"
          :label="`待学习 ${entries.length - masteredCount}`"
          @click="group = 'learning'"
        />
        <Button
          :outlined="group !== 'mastered'"
          :aria-pressed="group === 'mastered'"
          :label="`已掌握 ${masteredCount}`"
          @click="group = 'mastered'"
        />
      </div>
      <label class="vocabulary-search"
        ><i class="pi pi-search" aria-hidden="true" /><InputText
          v-model="query"
          placeholder="搜索单词或中文释义"
          aria-label="搜索词库"
          type="search"
      /></label>
    </div>
    <p v-if="loading" role="status">正在加载雅思词库…</p>
    <div v-else-if="error" role="alert">{{ error }} <Button label="重试" @click="load" /></div>
    <template v-else>
      <p v-if="!filtered.length" class="vocabulary-empty">
        {{
          query
            ? '没有找到匹配的词汇。'
            : group === 'mastered'
              ? '还没有已掌握的词汇，可从待学习分组中添加。'
              : '当前分组没有待学习词汇。'
        }}
      </p>
      <ul v-else class="vocabulary-list">
        <li v-for="entry in visibleEntries" :key="entry.id">
          <div>
            <strong>{{ entry.headword }}</strong>
            <p>{{ entry.definitionZh || '暂无中文释义' }}</p>
          </div>
          <Button
            size="small"
            outlined
            :icon="group === 'learning' ? 'pi pi-check' : 'pi pi-undo'"
            :label="group === 'learning' ? '标记掌握' : '重新学习'"
            :aria-label="`${entry.headword}：${group === 'learning' ? '标记已掌握' : '移回待学习'}`"
            @click="vocabulary.setMastered(entry.id, group === 'learning')"
          />
        </li>
      </ul>
      <nav class="vocabulary-pagination" aria-label="词库分页">
        <Button label="上一页" text :disabled="page <= 1" @click="page--" />
        <span>{{ page }} / {{ pages }} · {{ filtered.length }} 词</span>
        <Button label="下一页" text :disabled="page >= pages" @click="page++" />
      </nav>
    </template>
    <p class="vocabulary-footnote">
      <i class="pi pi-info-circle" aria-hidden="true" />
      掌握状态适用于所有词库与书籍，保存在当前浏览器。
    </p>
  </main>
</template>

<style scoped src="./vocabulary-page.css"></style>
