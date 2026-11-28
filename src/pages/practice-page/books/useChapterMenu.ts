import { computed, ref, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { MenuItem } from 'primevue/menuitem';
import { WORD_SESSION_MODES } from 'src/constants/practice';
import type { WordBookChapter, WordSessionMode } from 'src/models/practice';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';

export interface ChapterMenuActions {
  bookId: () => number;
  /** A new session of the chapter: in a given mode, or a restart in the last word mode. */
  start: (chapter: WordBookChapter, options: { mode?: WordSessionMode; restart?: boolean }) => void;
  markKnown: (chapter: WordBookChapter) => void;
  showWords: (chapter: WordBookChapter) => void;
}

export interface ChapterMenu {
  /** The chapter whose menu is open. */
  chapter: Ref<WordBookChapter | null>;
  items: ComputedRef<MenuItem[]>;
}

const MODE_ICONS: Record<WordSessionMode, string> = {
  smart: 'pi pi-bolt',
  dictation: 'pi pi-volume-up',
  recall: 'pi pi-pencil',
  listen_choice: 'pi pi-headphones',
  read_choice: 'pi pi-eye',
  walkman: 'pi pi-play-circle',
};

/** Items of the per-chapter menu of the book page. */
export function useChapterMenu(actions: ChapterMenuActions): ChapterMenu {
  const { t } = useI18n();
  const { modeLabel } = usePracticeLabels();
  const navigation = usePracticeNavigation();
  const chapter = ref<WordBookChapter | null>(null);

  const modeItems = (target: WordBookChapter): MenuItem[] =>
    WORD_SESSION_MODES.map((mode) => ({
      label: modeLabel(mode),
      icon: MODE_ICONS[mode],
      command: () => actions.start(target, { mode }),
    }));

  const otherItems = (target: WordBookChapter, bookId: number): MenuItem[] => [
    {
      label: t('practice.books.menu.words'),
      icon: 'pi pi-list',
      command: () => actions.showWords(target),
    },
    {
      label: t('practice.books.menu.markKnown'),
      icon: 'pi pi-check-circle',
      command: () => actions.markKnown(target),
    },
    {
      label: t('practice.books.menu.typing'),
      icon: 'pi pi-pen-to-square',
      command: () =>
        navigation.openTyping({ source: 'chapter', mode: 'normal', bookId, chapterId: target.id }),
    },
    {
      label: t('practice.books.menu.examples'),
      icon: 'pi pi-sparkles',
      command: () => navigation.openView('stories', { examples: `${bookId}:${target.id}` }),
    },
  ];

  const items = computed<MenuItem[]>(() => {
    const target = chapter.value;
    if (!target) return [];
    return [
      {
        label: t('practice.books.menu.restart'),
        icon: 'pi pi-replay',
        visible: target.unfinishedSessionId !== undefined,
        command: () => actions.start(target, { restart: true }),
      },
      { label: t('practice.books.menu.modes'), items: modeItems(target) },
      { separator: true },
      ...otherItems(target, actions.bookId()),
    ];
  });

  return { chapter, items };
}
