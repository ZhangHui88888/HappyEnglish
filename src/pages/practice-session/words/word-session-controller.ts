/**
 * A running word session: the core (engine, reporter, timer) with its audio, automatic moves,
 * learner actions and commands. Created inside the run's effect scope, where every part
 * registers its clean-up (SPEC rule 18). When the page goes away (reload, closed tab) the
 * progress, a mark still waiting for its undo and the queued answers are saved with requests
 * that outlive the page.
 */
import { onScopeDispose } from 'vue';
import type { WordSessionState } from 'src/models/practice';
import { createWordSessionAudio, type WordSessionAudio } from './word-session-audio';
import { createWordSessionCommands, type WordSessionCommands } from './word-session-commands';
import { createWordSessionCore, type WordSessionCore } from './word-session-core';
import { harvestMissingExamples } from './word-session-examples';
import { createWordSessionLearner, type WordSessionLearner } from './word-session-learner';
import { createWordSessionPacing, type WordSessionPacing } from './word-session-pacing';

export interface WordSessionController {
  readonly core: WordSessionCore;
  readonly audio: WordSessionAudio;
  readonly pacing: WordSessionPacing;
  readonly learner: WordSessionLearner;
  readonly commands: WordSessionCommands;
}

export function createWordSessionController(state: WordSessionState): WordSessionController {
  const core = createWordSessionCore(state);
  const audio = createWordSessionAudio(core);
  const pacing = createWordSessionPacing(core, audio);
  const learner = createWordSessionLearner(core);
  const commands = createWordSessionCommands(core);
  harvestMissingExamples(core);

  function onPageHide(): void {
    learner.keepMarks();
    core.saveProgress();
    core.reporter.sendOnExit();
  }
  window.addEventListener('pagehide', onPageHide);
  onScopeDispose(() => window.removeEventListener('pagehide', onPageHide));

  return { core, audio, pacing, learner, commands };
}
