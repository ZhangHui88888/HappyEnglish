/**
 * Run state of one drill session (SPEC rule 18). Items, answers, audio, active time and the
 * stored result live here in a detached effect scope, so the view that MainLayout re-creates on
 * a layout switch finds everything again: `acquireRun(drillRunKey(type, count, seed), …)`. With a
 * round seed the round is also kept in the tab's storage, so a reload restores it.
 */
import { computed, effectScope, ref, shallowRef } from 'vue';
import { useActiveTimer } from 'src/composables/practice/sessions/useActiveTimer';
import { useSoundEffects } from 'src/composables/practice/sessions/useSoundEffects';
import { isDrillAnswerCorrect } from 'src/services/practice/drills/drill-answer';
import { generateDrillItems } from 'src/services/practice/drills/drill-generator';
import { createSeededRandom } from 'src/services/practice/drills/drill-random';
import {
  drillActivityInput,
  judgeDrillAnswer,
  summarizeDrill,
  type DrillResult,
} from 'src/services/practice/drills/drill-session';
import type { DrillItem, DrillType } from 'src/services/practice/drills/drill-types';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { toLocalDate } from 'src/utils/practice-dates';
import { checkSpeechService, useDrillAudio } from './drill-audio';
import { keepRound, readDrillRound, type DrillRound } from './drill-round-store';
import type { DrillPhase, DrillRun, DrillRunConfig } from './drill-run-types';
import { useDrillSave } from './drill-save';

/** A correct answer stays on screen this long before the next item comes. */
const AUTO_ADVANCE_MS = 800;
const PREFETCH_AHEAD = 3;

/** `drill:<type>:<count>`, plus `:<seed>` for a round with a seed. */
export function drillRunKey(type: DrillType, count: number, seed?: number): string {
  return seed === undefined ? `drill:${type}:${count}` : `drill:${type}:${count}:${seed}`;
}

function setupRun(config: DrillRunConfig): DrillRun {
  const preferences = usePracticePreferencesStore();
  const reader = useReaderStore();
  const timer = useActiveTimer();
  const sounds = useSoundEffects();
  const audio = useDrillAudio(timer);
  const save = useDrillSave();
  const roundKey =
    config.seed === undefined ? undefined : drillRunKey(config.type, config.count, config.seed);
  const restored = roundKey === undefined ? undefined : readDrillRound(roundKey);

  const freshItems = (seed?: number): DrillItem[] =>
    generateDrillItems(config.type, config.count, {
      random: seed === undefined ? Math.random : createSeededRandom(seed),
      accent: reader.wordPronunciation,
    });

  const items = shallowRef<readonly DrillItem[]>(restored?.items ?? freshItems(config.seed));
  const index = ref(restored?.index ?? 0);
  const phase = ref<DrillPhase>(restored?.phase ?? 'answering');
  const input = ref(restored?.input ?? '');
  const results = shallowRef<readonly DrillResult[]>(restored?.results ?? []);
  const ttsDown = ref(false);
  const activeMs = ref(restored?.activeMs ?? 0);
  const current = computed(() => items.value[index.value]);
  const summary = computed(() => summarizeDrill(results.value));
  let subset = restored?.subset ?? false;
  /** Active time of the running round from before a reload. */
  let earlierActiveMs = restored?.phase === 'finished' ? 0 : (restored?.activeMs ?? 0);
  let advanceTimer: ReturnType<typeof setTimeout> | undefined;

  /** Plays the current item, then downloads the next items' audio in advance. */
  function playCurrent(): void {
    const item = current.value;
    const upcoming = items.value.slice(index.value + 1, index.value + 1 + PREFETCH_AHEAD);
    void audio.play(item).then(() => {
      if (current.value === item) audio.prefetch(upcoming);
    });
  }

  /** Shows the current item: empty input and its audio. */
  function present(): void {
    input.value = '';
    phase.value = 'answering';
    playCurrent();
  }

  function storeResult(): void {
    save.store(
      drillActivityInput({
        type: config.type,
        title: config.title,
        localDate: toLocalDate(),
        activeMs: activeMs.value,
        summary: summary.value,
        subset,
      }),
    );
  }

  function finish(): void {
    phase.value = 'finished';
    audio.stop();
    sounds.complete();
    activeMs.value = earlierActiveMs + timer.takeDelta();
    earlierActiveMs = 0;
    storeResult();
  }

  function advance(): void {
    clearTimeout(advanceTimer);
    if (index.value + 1 >= items.value.length) {
      finish();
      return;
    }
    index.value += 1;
    present();
  }

  function next(): void {
    if (phase.value === 'revealed') advance();
  }

  function reveal(result: DrillResult): void {
    timer.markActive();
    results.value = [...results.value, result];
    phase.value = 'revealed';
    if (result.outcome !== 'correct') {
      sounds.wrong();
      return;
    }
    sounds.correct();
    advanceTimer = setTimeout(next, AUTO_ADVANCE_MS);
  }

  /** The current item while it waits for an answer. */
  const answerable = (): DrillItem | undefined =>
    phase.value === 'answering' ? current.value : undefined;

  function submit(): void {
    const item = answerable();
    if (item && input.value.trim() !== '') reveal(judgeDrillAnswer(item, input.value));
  }

  function typed(): void {
    timer.markActive();
    sounds.key();
    const item = answerable();
    const auto = preferences.preferences.answer.autoSubmit;
    if (item && auto && isDrillAnswerCorrect(input.value, item.accepted)) submit();
  }

  function giveUp(): void {
    const item = answerable();
    if (item) reveal({ item, outcome: 'wrong', input: '' });
  }

  function skip(): void {
    const item = answerable();
    if (!item) return;
    timer.markActive();
    results.value = [...results.value, { item, outcome: 'skipped', input: '' }];
    advance();
  }

  function restart(scope: 'all' | 'missed'): void {
    if (phase.value !== 'finished') return;
    const missed = summary.value.missed.map((result) => result.item);
    subset = scope === 'missed' && missed.length > 0;
    items.value = subset ? missed : freshItems();
    results.value = [];
    index.value = 0;
    // The next result counts its active time from here.
    timer.takeDelta();
    earlierActiveMs = 0;
    present();
  }

  /** Where a restored round goes on: the item it showed, or its summary (stored once). */
  function resume(round: DrillRound): void {
    if (round.phase === 'answering') playCurrent();
    else if (round.phase === 'finished' && !round.saved) storeResult();
  }

  const snapshot = (): DrillRound => {
    const finished = phase.value === 'finished';
    return {
      items: [...items.value],
      results: [...results.value],
      index: index.value,
      phase: phase.value,
      input: input.value,
      subset,
      activeMs: finished ? activeMs.value : earlierActiveMs + timer.totalMs.value,
      saved: finished && save.state.value === 'saved',
    };
  };

  if (roundKey !== undefined) {
    keepRound(roundKey, snapshot, () => [
      items.value,
      results.value,
      index.value,
      phase.value,
      input.value,
      save.state.value,
    ]);
  }

  checkSpeechService(() => {
    ttsDown.value = true;
  });
  if (restored) resume(restored);
  else present();

  return {
    items,
    phase,
    input,
    results,
    current,
    summary,
    audio: audio.state,
    audioError: audio.errorCode,
    ttsDown,
    activeMs,
    saveState: save.state,
    saveError: save.error,
    retrySave: save.retry,
    play: () => audio.play(current.value),
    typed,
    submit,
    giveUp,
    skip,
    next,
    restart,
    markActive: timer.markActive,
    dispose: () => clearTimeout(advanceTimer),
  };
}

/** A new run with fresh items; its first item starts playing right away. */
export function createDrillRun(config: DrillRunConfig): DrillRun {
  const scope = effectScope(true);
  const run = scope.run(() => setupRun(config));
  if (!run) throw new Error('The drill run could not be created.');
  return {
    ...run,
    dispose: () => {
      run.dispose();
      scope.stop();
    },
  };
}
