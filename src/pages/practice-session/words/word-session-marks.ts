/**
 * Marking words as known inside a word session (SPEC 6.9). The word leaves the queue at once,
 * but its mastery (`PUT /words/mastery`) is only sent once the undo is gone: when the notice
 * that offers it expires, is closed or replaced, before the summary, when the session is left,
 * or when the session is reopened after the page went away with a mark still waiting. Undo
 * therefore cancels a mark the server never saw; an un-mark on the server would clear the
 * word's review schedule (SPEC 6.7). Sent marks go into the session meta (a resumed run leaves
 * those words out) and into the reader's vocabulary (`applyServerMastery`).
 */
import { onScopeDispose } from 'vue';
import type { PracticeWord } from 'src/models/practice';
import { PracticeApi } from 'src/services/practice-api';
import { markKnown, undoMarkKnown } from 'src/services/practice/sessions/word-session-flow';
import { recordOf, wordOf } from 'src/services/practice/sessions/word-session-state';
import { useVocabularyStore } from 'src/stores/vocabulary';
import type { WordSessionCore } from './word-session-core';
import { KNOWN_WORDS_META, PENDING_KNOWN_META, metaWordKeys } from './word-session-resume';

export interface WordSessionMarks {
  isKnown: (wordKey: string) => boolean;
  /** The word's mark still waits for its undo (nothing was sent for it). */
  isPending: (wordKey: string) => boolean;
  /** Takes the word out of the queue; false when it cannot be marked. */
  mark: (word: PracticeWord) => boolean;
  /** Undo: the waiting mark is dropped and its word goes back into the queue. */
  cancel: () => void;
  /** Takes back a mark that was sent already: an explicit un-mark on the server. */
  unmark: (word: PracticeWord) => void;
  /** Sends the waiting mark now (its undo is gone). */
  commit: () => Promise<void>;
  /** The page is going away: the waiting mark is kept in the meta and sent on reopening. */
  persist: () => void;
}

export function createWordSessionMarks(
  core: WordSessionCore,
  onError: (error: unknown) => void,
): WordSessionMarks {
  const vocabulary = useVocabularyStore();
  const { meta } = core.state.session;
  const sent = new Set(metaWordKeys(meta, KNOWN_WORDS_META));
  /** Marks an earlier visit left waiting when its page went away. */
  let remembered = metaWordKeys(meta, PENDING_KNOWN_META);
  let pending: PracticeWord | null = null;

  const isKnown = (wordKey: string): boolean => recordOf(core.engine.value, wordKey).known;

  /** Back into the queue; once the session is over its summary stays as it is. */
  function restore(wordKey: string): void {
    if (core.finish.value !== 'running' || !isKnown(wordKey)) return;
    core.apply(undoMarkKnown(core.engine.value, wordKey));
  }

  async function send(word: PracticeWord, mastered: boolean): Promise<void> {
    // Queued answers go first: a later wrong outcome would undo the mastery on the server.
    await core.reporter.flush();
    await PracticeApi.setMastery({ wordKey: word.wordKey, mastered });
    if (word.entryId !== undefined) vocabulary.applyServerMastery([word.entryId], mastered);
  }

  function rememberSent(wordKey: string, known: boolean): void {
    if (known) sent.add(wordKey);
    else sent.delete(wordKey);
    const waiting = remembered.filter((key) => key !== wordKey);
    const forgotten = waiting.length !== remembered.length;
    remembered = waiting;
    void core.reporter.patch({
      meta: {
        [KNOWN_WORDS_META]: [...sent],
        ...(forgotten ? { [PENDING_KNOWN_META]: waiting } : {}),
      },
    });
  }

  async function commitWord(word: PracticeWord): Promise<void> {
    try {
      await send(word, true);
      rememberSent(word.wordKey, true);
    } catch (error) {
      restore(word.wordKey);
      onError(error);
    }
  }

  function commit(): Promise<void> {
    const word = pending;
    pending = null;
    return word ? commitWord(word) : Promise.resolve();
  }

  function mark(word: PracticeWord): boolean {
    const update = markKnown(core.engine.value, word.wordKey);
    if (update.event === 'ignored') return false;
    void commit();
    core.apply(update);
    pending = word;
    return true;
  }

  function cancel(): void {
    const word = pending;
    pending = null;
    if (word) restore(word.wordKey);
  }

  function unmark(word: PracticeWord): void {
    restore(word.wordKey);
    send(word, false)
      .then(() => rememberSent(word.wordKey, false))
      .catch(onError);
  }

  function persist(): void {
    if (!pending) return;
    remembered = [...new Set([...remembered, pending.wordKey])];
    void core.reporter.patch({ meta: { [PENDING_KNOWN_META]: remembered } });
  }

  for (const wordKey of remembered) {
    const word = wordOf(core.engine.value, wordKey);
    if (word) void commitWord(word);
  }
  core.beforeCompletion(commit);
  onScopeDispose(() => void commit());

  return {
    isKnown,
    isPending: (wordKey) => pending?.wordKey === wordKey,
    mark,
    cancel,
    unmark,
    commit,
    persist,
  };
}
