import type { DrillType } from 'src/services/practice/drills/drill-types';

/** PrimeIcons class of each drill, shared by its card and its rows in the recent list. */
export const DRILL_ICONS: Readonly<Record<DrillType, string>> = {
  numbers: 'pi-calculator',
  dates: 'pi-calendar',
  codes: 'pi-phone',
  names: 'pi-user',
};
