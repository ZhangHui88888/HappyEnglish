import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import { intInRange, json, localDateParam } from '../../http-helpers';
import type { PracticeRoute } from '../route-table';
import { loadStatsOverview } from '../stats/stats-service';

// 统计：/api/practice/stats…

const STATS_DAYS = PRACTICE_LIMITS.statsDays;
/** API.md: `days` defaults to 7, the shortest window. */
const DEFAULT_STATS_DAYS = STATS_DAYS.min;

export const statsRoutes: PracticeRoute[] = [
  {
    method: 'GET',
    pattern: /^\/api\/practice\/stats\/overview$/,
    async handle({ url }) {
      const localDate = localDateParam(url.searchParams.get('localDate'), 'localDate');
      const days = intInRange(
        url.searchParams.get('days'),
        'days',
        STATS_DAYS.min,
        STATS_DAYS.max,
        DEFAULT_STATS_DAYS,
      );
      return json(await loadStatsOverview(localDate, days));
    },
  },
];
