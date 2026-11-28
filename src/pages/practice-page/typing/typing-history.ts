/** Rows of the Typing view's history: the newest typing runs with their stored numbers. */
import { useI18n } from 'vue-i18n';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { PracticeSession } from 'src/models/practice';
import { readTypingMeta } from 'src/services/practice/typing/typing-result';
import { formatAccuracy } from 'src/services/practice/typing/typing-stats';
import { TYPING_MODES } from 'src/services/practice/typing/typing-target';

/** How many runs the history shows. */
export const TYPING_HISTORY_SIZE = 20;

interface TypingHistoryRow {
  id: number;
  title: string;
  date: string;
  mode: string;
  /** "—" when the run stored no speed (never a made-up 0). */
  wpm: string;
  /** "—" when the run stored no accuracy. */
  accuracy: string;
  /** '' for normal runs. */
  score: string;
}

/**
 * The calendar day `YYYY-MM-DD` in `locale`'s medium date style, built from its parts (never
 * through UTC, so the day cannot shift); the text itself when it is not a date.
 */
function formatHistoryDate(localDate: string, locale: string): string {
  const [year = Number.NaN, month = Number.NaN, day = Number.NaN] = localDate
    .split('-')
    .map(Number);
  const calendarDay = new Date(year, month - 1, day);
  return Number.isNaN(calendarDay.getTime())
    ? localDate
    : calendarDay.toLocaleDateString(locale, { dateStyle: 'medium' });
}

/** The fastest stored run, `undefined` when no run has a speed. */
export function bestWpm(sessions: readonly PracticeSession[]): number | undefined {
  const speeds = sessions
    .map((session) => readTypingMeta(session.meta).wpm)
    .filter((wpm): wpm is number => wpm !== undefined);
  return speeds.length > 0 ? Math.max(...speeds) : undefined;
}

/** Turns stored typing sessions into display rows in the UI language. */
export function useTypingHistoryRows(): (
  sessions: readonly PracticeSession[],
) => TypingHistoryRow[] {
  const { t, locale } = useI18n();
  const { sessionTitle } = usePracticeLabels();
  const modeName = (mode: string): string =>
    (TYPING_MODES as readonly string[]).includes(mode) ? t(`practice.typing.modes.${mode}`) : mode;

  const noValue = (): string => t('practice.typing.history.noValue');
  const speed = (wpm: number | undefined): string =>
    wpm === undefined ? noValue() : t('practice.typing.history.wpm', { count: wpm });
  const accuracy = (ratio: number | undefined): string =>
    ratio === undefined
      ? noValue()
      : t('practice.common.units.percent', { count: formatAccuracy(ratio, locale.value) });

  return (sessions) =>
    sessions.map((session) => {
      const meta = readTypingMeta(session.meta);
      return {
        id: session.id,
        title: sessionTitle(session),
        date: formatHistoryDate(session.localDate, locale.value),
        mode: modeName(session.mode),
        wpm: speed(meta.wpm),
        accuracy: accuracy(meta.accuracy),
        score:
          meta.score === undefined ? '' : t('practice.typing.history.score', { count: meta.score }),
      };
    });
}
