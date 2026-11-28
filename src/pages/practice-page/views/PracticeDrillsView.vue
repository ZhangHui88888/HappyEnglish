<script setup lang="ts">
/**
 * Listening drills (`/practice/drills`): the four generated drills with an example each, the
 * number of items per drill, and the recent drill runs.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import PracticeSectionHeader from 'src/components/practice/PracticeSectionHeader.vue';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import { drillExample } from 'src/services/practice/drills/drill-generator';
import {
  DEFAULT_DRILL_COUNT,
  DRILL_TYPES,
  type DrillType,
} from 'src/services/practice/drills/drill-types';
import { useReaderStore } from 'src/stores/reader';
import DrillCountPicker from '../drills/DrillCountPicker.vue';
import DrillRecentRuns from '../drills/DrillRecentRuns.vue';
import DrillTypeCard from '../drills/DrillTypeCard.vue';

const { t } = useI18n();
const navigation = usePracticeNavigation();
const reader = useReaderStore();

const count = ref(DEFAULT_DRILL_COUNT);
const cards = computed(() =>
  DRILL_TYPES.map((type) => ({ type, example: drillExample(type, reader.wordPronunciation) })),
);

function start(type: DrillType, items = count.value): void {
  navigation.openDrill(type, items);
}
</script>

<template>
  <div class="practice-drills">
    <section class="practice-drills__section">
      <PracticeSectionHeader
        :title="t('practice.drills.view.choose')"
        :subtitle="t('practice.drills.intro')"
      >
        <template #actions>
          <DrillCountPicker v-model="count" />
        </template>
      </PracticeSectionHeader>
      <div class="practice-drills__grid">
        <DrillTypeCard
          v-for="card in cards"
          :key="card.type"
          :type="card.type"
          :example="card.example"
          @start="start(card.type)"
        />
      </div>
    </section>
    <section class="practice-drills__section">
      <PracticeSectionHeader :title="t('practice.drills.view.recent')" />
      <DrillRecentRuns @again="start" />
    </section>
  </div>
</template>

<style scoped>
.practice-drills {
  display: flex;
  flex-direction: column;
  gap: 1.75rem;
  min-width: 0;
}

.practice-drills__section {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  min-width: 0;
}

.practice-drills__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  gap: 0.85rem;
}
</style>
