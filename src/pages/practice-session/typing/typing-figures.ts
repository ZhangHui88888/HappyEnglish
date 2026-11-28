/**
 * The figures of a typing readout (live bar and result screen) as label / value pairs in the
 * UI language: speed, accuracy, time and errors, plus characters, score and level when given.
 */
import { useI18n } from 'vue-i18n';
import { formatAccuracy, formatClock } from 'src/services/practice/typing/typing-stats';

interface TypingFigure {
  key: string;
  label: string;
  value: string;
}

interface FigureValues {
  wpm: number;
  /** 0–1. */
  accuracy: number;
  elapsedMs: number;
  errors: number;
  characters?: number;
  score?: number;
  level?: number;
}

type CountField = 'characters' | 'score' | 'level';

const COUNT_FIGURES: ReadonlyArray<readonly [CountField, string]> = [
  ['characters', 'practice.typing.stats.characters'],
  ['score', 'practice.typing.stats.score'],
  ['level', 'practice.typing.stats.level'],
];

export function useTypingFigures(): (values: FigureValues) => TypingFigure[] {
  const { t, locale } = useI18n();
  return (values) => {
    const figures: TypingFigure[] = [
      { key: 'wpm', label: t('practice.typing.stats.wpm'), value: String(values.wpm) },
      {
        key: 'accuracy',
        label: t('practice.common.labels.accuracy'),
        value: t('practice.common.units.percent', {
          count: formatAccuracy(values.accuracy, locale.value),
        }),
      },
      {
        key: 'time',
        label: t('practice.common.labels.time'),
        value: formatClock(values.elapsedMs),
      },
      { key: 'errors', label: t('practice.typing.stats.errors'), value: String(values.errors) },
    ];
    for (const [field, labelKey] of COUNT_FIGURES) {
      const count = values[field];
      if (count !== undefined)
        figures.push({ key: field, label: t(labelKey), value: String(count) });
    }
    return figures;
  };
}
