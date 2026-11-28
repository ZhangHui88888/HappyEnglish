<script setup lang="ts">
/** Shown instead of the material list while it is empty: the two ways to add a material. */
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';

const emit = defineEmits<{ chapter: []; custom: [] }>();

const { t } = useI18n();

interface Way {
  key: 'chapter' | 'custom';
  icon: string;
  label: string;
  text: string;
}

const WAYS: readonly Way[] = [
  {
    key: 'chapter',
    icon: 'pi pi-book',
    label: 'practice.listening.actions.fromChapter',
    text: 'practice.listening.empty.chapter',
  },
  {
    key: 'custom',
    icon: 'pi pi-file-edit',
    label: 'practice.listening.actions.customText',
    text: 'practice.listening.empty.custom',
  },
];

const choose = (key: Way['key']): void => {
  if (key === 'chapter') emit('chapter');
  else emit('custom');
};
</script>

<template>
  <section class="listening-empty" aria-labelledby="listening-empty-title">
    <i class="pi pi-headphones listening-empty__icon" aria-hidden="true" />
    <h3 id="listening-empty-title" class="listening-empty__title">
      {{ t('practice.listening.empty.title') }}
    </h3>
    <p class="listening-empty__text">{{ t('practice.listening.empty.text') }}</p>
    <ul class="listening-empty__ways">
      <li v-for="way in WAYS" :key="way.key" class="listening-empty__way">
        <p class="listening-empty__way-text">{{ t(way.text) }}</p>
        <Button size="small" :icon="way.icon" :label="t(way.label)" @click="choose(way.key)" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
.listening-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 2rem 1.25rem;
  border: 1px dashed var(--ui-border);
  border-radius: 14px;
  color: rgb(var(--ui-ink));
  text-align: center;
}

.listening-empty__icon {
  color: var(--ui-accent);
  font-size: 1.6rem;
}

.listening-empty__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.listening-empty__text {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.88rem;
}

.listening-empty__ways {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.75rem;
  width: 100%;
  max-width: 40rem;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}

.listening-empty__way {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 1rem;
  border-radius: 12px;
  background: var(--white-opacity-4);
}

.listening-empty__way-text {
  margin: 0;
  color: var(--ui-muted);
  font-size: 0.85rem;
  line-height: 1.5;
}
</style>
