/**
 * Shared types of the listening session (`/practice/session/listening`): what the URL asks for,
 * the sentences a run works through, and the core state every controller of a run reads.
 */
import type { ComputedRef, Ref, ShallowRef } from 'vue';
import type {
  ListeningMode,
  ListeningSentence,
  SentenceErrorItem,
} from 'src/models/practice-listening';

/** `all` = the whole material, `review` = its fuzzy / lost / imperfect sentences, `errors` = the sentence mistake book. */
export type ListeningScope = 'all' | 'review' | 'errors';

export interface ListeningSessionConfig {
  mode: ListeningMode;
  scope: ListeningScope;
  /** Absent for the sentence mistakes of every material (`scope: 'errors'`). */
  materialId?: number;
  /** Ordinal (1-based) of the sentence to start at instead of resuming. */
  from?: number;
}

/** A sentence of a run; sentences of the mistake book also name their material. */
export type SessionSentence = ListeningSentence &
  Partial<Pick<SentenceErrorItem, 'materialId' | 'materialTitle'>>;

/** What a run loads before it starts. */
export interface ListeningSessionData {
  /** Stored title of the material (data); `''` for the mistake book. */
  title: string;
  /** Every sentence of the material (or of the mistake book), in order. */
  sentences: SessionSentence[];
  /** Lower-cased name tokens of the material; empty for the mistake book (loaded per material). */
  names: string[];
}

/** `answering`: the sentence is being listened to; `revealed`: it was rated or dictated. */
export type ListeningPhase = 'answering' | 'revealed';

/** State shared by the controllers of one run. */
export interface ListeningCore {
  config: ListeningSessionConfig;
  /** The sentences of the run (the scope), replaced as a whole when one changes. */
  sentences: ShallowRef<SessionSentence[]>;
  cursor: Ref<number>;
  phase: Ref<ListeningPhase>;
  current: ComputedRef<SessionSentence | undefined>;
  /** Stores the newest server state of a sentence of the run. */
  replaceSentence: (sentence: ListeningSentence) => void;
  /** Counts a sentence as done in this run (rated, dictated or played to the end). */
  markHandled: (sentenceId: number) => void;
}
