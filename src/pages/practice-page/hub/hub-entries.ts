import type { PracticeSection } from 'src/composables/practice/shared/usePracticeLabels';
import { practiceViewPath } from 'src/composables/practice/shared/usePracticeNavigation';

/** Key of an entry tile; also the key of its description under `practice.hub.entries`. */
export type HubEntryKey =
  | 'books'
  | 'mistakes'
  | 'favorites'
  | 'mastery'
  | 'listening'
  | 'drills'
  | 'typing'
  | 'plan'
  | 'vocabTest'
  | 'stories'
  | 'stats'
  | 'vocabulary';

export interface HubEntry {
  key: HubEntryKey;
  /** Section whose name the tile shows. */
  section: PracticeSection;
  icon: string;
  /** Path the tile links to. */
  to: string;
}

export interface HubLink {
  to: string;
  label: string;
}

/** An entry with its texts, ready to render. */
export interface HubTile extends HubEntry {
  label: string;
  description: string;
  /** Size of the list the tile opens, one text per figure; empty while the statistics are missing. */
  counts: string[];
  /** A second link inside the tile: the sentence tab of the mistake book. */
  extra: HubLink | undefined;
}

/** The sentence tab of the mistake book. */
export const SENTENCE_MISTAKES_PATH = `${practiceViewPath('mistakes')}?tab=sentences`;

/** The reading vocabulary page lives outside the practice suite (same link as the section nav). */
const VOCABULARY_PATH = '/vocabulary';

/** Every practice area in the order of the section navigation, then the reader's word list. */
export const HUB_ENTRIES: readonly HubEntry[] = [
  { key: 'books', section: 'books', icon: 'pi pi-book', to: practiceViewPath('books') },
  {
    key: 'mistakes',
    section: 'mistakes',
    icon: 'pi pi-times-circle',
    to: practiceViewPath('mistakes'),
  },
  {
    key: 'favorites',
    section: 'favorites',
    icon: 'pi pi-bookmark',
    to: practiceViewPath('favorites'),
  },
  { key: 'mastery', section: 'mastery', icon: 'pi pi-verified', to: practiceViewPath('mastery') },
  {
    key: 'listening',
    section: 'listening',
    icon: 'pi pi-headphones',
    to: practiceViewPath('listening'),
  },
  { key: 'drills', section: 'drills', icon: 'pi pi-volume-up', to: practiceViewPath('drills') },
  { key: 'typing', section: 'typing', icon: 'pi pi-desktop', to: practiceViewPath('typing') },
  { key: 'plan', section: 'plan', icon: 'pi pi-calendar', to: practiceViewPath('plan') },
  {
    key: 'vocabTest',
    section: 'vocab-test',
    icon: 'pi pi-gauge',
    to: practiceViewPath('vocab-test'),
  },
  { key: 'stories', section: 'stories', icon: 'pi pi-sparkles', to: practiceViewPath('stories') },
  { key: 'stats', section: 'stats', icon: 'pi pi-chart-bar', to: practiceViewPath('stats') },
  { key: 'vocabulary', section: 'vocabulary', icon: 'pi pi-language', to: VOCABULARY_PATH },
];
