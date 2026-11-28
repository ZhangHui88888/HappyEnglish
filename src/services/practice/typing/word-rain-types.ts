/** State of the "word rain" typing game (see `word-rain-engine.ts`). */

export interface RainSettings {
  lanes: number;
  /** prefers-reduced-motion: slower words. */
  slowMotion: boolean;
  seed: number;
}

export interface RainWord {
  readonly id: number;
  readonly text: string;
  readonly lane: number;
  /** 0 at the top, 1 on the ground. */
  readonly progress: number;
  /** Letters typed so far (only the locked word has any). */
  readonly typed: number;
}

export interface RainState {
  readonly settings: RainSettings;
  readonly pool: readonly string[];
  /** Pool indices in drawing order (see `word-rain-deck.ts`). */
  readonly order: readonly number[];
  readonly cursor: number;
  readonly words: readonly RainWord[];
  /** The word being typed. */
  readonly targetId: number | null;
  readonly nextId: number;
  readonly untilSpawnMs: number;
  readonly elapsedMs: number;
  readonly score: number;
  /** Clears in a row without a wrong key or a lost word. */
  readonly combo: number;
  readonly lives: number;
  readonly cleared: number;
  readonly missed: number;
  readonly keystrokes: number;
  readonly errors: number;
  readonly correctCharacters: number;
  /** State of the random generator. */
  readonly random: number;
  readonly over: boolean;
}

export type RainEvent = 'hit' | 'wrong' | 'clear' | 'levelUp' | 'miss' | 'over';

export interface RainUpdate {
  readonly state: RainState;
  /** What happened, in order. */
  readonly events: readonly RainEvent[];
}
