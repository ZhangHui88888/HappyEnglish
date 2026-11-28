<script setup lang="ts">
/**
 * The word-list drawer (SPEC 6.9): every word of the session with its status and its IPA in
 * the reader's accent. The spelling of words still to practise is masked in the spelling and
 * listening modes until "show words" is on; each row can play, save or mark its word as known.
 * While it is open the session's automatic moves wait.
 */
import { computed, ref, toRef } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Drawer from 'primevue/drawer';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import PracticeWordRow from 'src/components/practice/PracticeWordRow.vue';
import { useSessionHold } from 'src/composables/practice/sessions/useSessionHold';
import { useOverlayCloseStack } from 'src/composables/useOverlayCloseStack';
import type { PracticeWord } from 'src/models/practice';
import { phoneticOf } from 'src/pages/practice-page/mistakes/word-list-format';
import type { WordStatusEntry } from 'src/services/practice/sessions/word-session-progress';
import { useReaderStore } from 'src/stores/reader';

const props = defineProps<{
  visible: boolean;
  entries: readonly WordStatusEntry[];
  /** The mode masks pending spellings (dictation, recall, listen-choice, smart). */
  maskPending: boolean;
  favoriteKeys: readonly string[];
  /** Words marked known in this session (an answered word keeps its result as status). */
  knownKeys: readonly string[];
}>();
const emit = defineEmits<{
  'update:visible': [visible: boolean];
  favorite: [word: PracticeWord];
  known: [word: PracticeWord];
}>();

const { t } = useI18n();
const reader = useReaderStore();
const showWords = ref(false);

const done = computed(() => props.entries.filter((entry) => entry.status !== 'pending').length);
const rows = computed(() =>
  props.entries.map(({ word, status }) => {
    const masked = props.maskPending && status === 'pending' && !showWords.value;
    const favorite = props.favoriteKeys.includes(word.wordKey);
    const known = props.knownKeys.includes(word.wordKey);
    return {
      word,
      status,
      masked,
      phonetic: masked ? '' : phoneticOf(word, reader.wordPronunciation),
      meaning: word.shortDefinition?.text ?? word.senses[0]?.text ?? '',
      statusLabel: t(`practice.session.list.status.${status}`),
      favorite,
      favoriteLabel: t(
        favorite ? 'practice.common.wordCard.saved' : 'practice.common.wordCard.saveWord',
      ),
      known,
      knownLabel: t(
        known ? 'practice.common.wordCard.known' : 'practice.common.wordCard.markKnown',
      ),
    };
  }),
);

const close = (): void => emit('update:visible', false);
const open = toRef(props, 'visible');
useOverlayCloseStack({ isOpen: open, onClose: close });
useSessionHold(open);
</script>

<template>
  <Drawer
    :visible="visible"
    position="right"
    class="word-list-drawer"
    :header="t('practice.session.list.title')"
    :close-on-escape="false"
    @update:visible="emit('update:visible', $event)"
  >
    <div class="word-list-drawer__bar">
      <span class="word-list-drawer__count">
        {{ t('practice.session.list.progress', { done, total: entries.length }) }}
      </span>
      <Button
        v-if="maskPending"
        size="small"
        text
        :icon="showWords ? 'pi pi-eye-slash' : 'pi pi-eye'"
        :label="t('practice.session.list.showWords')"
        :aria-pressed="showWords"
        @click="showWords = !showWords"
      />
    </div>
    <ul class="word-list-drawer__rows">
      <li
        v-for="row in rows"
        :key="row.word.wordKey"
        class="word-list-drawer__row"
        :class="`word-list-drawer__row--${row.status}`"
      >
        <PracticeWordRow
          :headword="row.word.headword"
          :phonetic="row.phonetic"
          :meaning="row.meaning"
          :masked="row.masked"
        >
          <template #actions>
            <span class="word-list-drawer__status">{{ row.statusLabel }}</span>
            <PracticeSpeakButton :text="row.word.headword" />
            <Button
              :icon="row.favorite ? 'pi pi-star-fill' : 'pi pi-star'"
              text
              rounded
              size="small"
              :aria-label="row.favoriteLabel"
              :aria-pressed="row.favorite"
              @click="emit('favorite', row.word)"
            />
            <Button
              icon="pi pi-check-circle"
              text
              rounded
              size="small"
              :severity="row.known ? 'success' : 'secondary'"
              :aria-label="row.knownLabel"
              :aria-pressed="row.known"
              @click="emit('known', row.word)"
            />
          </template>
        </PracticeWordRow>
      </li>
    </ul>
  </Drawer>
</template>

<style scoped>
.word-list-drawer__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--ui-border);
}

.word-list-drawer__count {
  color: var(--ui-muted);
  font-size: 0.85rem;
}

.word-list-drawer__rows {
  display: flex;
  flex-direction: column;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}

.word-list-drawer__row {
  border-left: 3px solid transparent;
}

.word-list-drawer__row--correct {
  border-left-color: var(--color-success);
}

.word-list-drawer__row--wrong {
  border-left-color: var(--color-danger);
}

.word-list-drawer__row--skipped,
.word-list-drawer__row--known {
  border-left-color: var(--ui-border);
}

.word-list-drawer__status {
  color: var(--ui-muted);
  font-size: 0.75rem;
  white-space: nowrap;
}

:global(.p-drawer-right .word-list-drawer.p-drawer) {
  width: min(26rem, 100vw);
  border-color: var(--ui-border);
  background: var(--ui-panel);
  color: rgb(var(--ui-ink));
}
</style>
