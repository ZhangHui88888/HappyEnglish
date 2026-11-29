<script setup lang="ts">
/**
 * The session toolbar (top right of the shell): mode switcher, chapter switcher (chapter
 * sessions), word list, practice settings and the immersive toggle. Phones leave the toggle
 * out: their app shell already gives the whole screen to a session, and the title needs the room.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { WordSessionMode } from 'src/models/practice';
import { useUiStore } from 'src/stores/ui';
import WordChapterMenu from './WordChapterMenu.vue';
import WordIconButtons, { type IconButtonItem } from './WordIconButtons.vue';
import WordModeMenu from './WordModeMenu.vue';

const props = defineProps<{
  mode: WordSessionMode;
  unavailableModes: readonly WordSessionMode[];
  /** The chapter of a chapter session (the chapter switcher); `undefined` otherwise. */
  chapter: { bookId: number; chapterId: number } | undefined;
  busy: boolean;
  listOpen: boolean;
  immersive: boolean;
}>();
const emit = defineEmits<{
  mode: [mode: WordSessionMode];
  chapter: [chapterId: number, sessionId: number | undefined];
  list: [];
  settings: [];
  immersive: [value: boolean];
}>();

const { t } = useI18n();
const ui = useUiStore();

const buttons = computed<IconButtonItem[]>(() => {
  const items: IconButtonItem[] = [
    {
      id: 'list',
      icon: 'pi pi-list',
      label: t('practice.session.toolbar.wordList'),
      pressed: props.listOpen,
    },
    { id: 'settings', icon: 'pi pi-cog', label: t('practice.session.toolbar.settings') },
  ];
  if (ui.deviceType === 'phone') return items;
  items.push({
    id: 'immersive',
    icon: props.immersive ? 'pi pi-window-minimize' : 'pi pi-window-maximize',
    label: t(
      props.immersive
        ? 'practice.session.toolbar.leaveImmersive'
        : 'practice.session.toolbar.immersive',
    ),
    pressed: props.immersive,
  });
  return items;
});

function press(id: string): void {
  if (id === 'list') emit('list');
  else if (id === 'settings') emit('settings');
  else emit('immersive', !props.immersive);
}
</script>

<template>
  <div class="word-session-toolbar">
    <WordModeMenu
      :mode="mode"
      :unavailable="unavailableModes"
      :busy="busy"
      @select="emit('mode', $event)"
    />
    <WordChapterMenu
      v-if="chapter"
      :book-id="chapter.bookId"
      :chapter-id="chapter.chapterId"
      :busy="busy"
      @select="(chapterId, sessionId) => emit('chapter', chapterId, sessionId)"
    />
    <WordIconButtons :items="buttons" @press="press" />
  </div>
</template>

<style scoped>
.word-session-toolbar {
  display: flex;
  align-items: center;
  gap: 0.15rem;
}
</style>
