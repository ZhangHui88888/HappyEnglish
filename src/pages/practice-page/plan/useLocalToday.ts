import { onScopeDispose, readonly, ref, type Ref } from 'vue';
import { toLocalDate } from 'src/utils/practice-dates';

/** Waits a little past midnight, so the clock has surely turned to the new day. */
const AFTER_MIDNIGHT_MS = 1000;

/** Milliseconds from `now` to the next local midnight (daylight saving included). */
function msUntilNextDay(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return midnight.getTime() - now.getTime();
}

/**
 * Today's local date (`YYYY-MM-DD`) that follows the clock while the page stays open: it is
 * read again just after midnight and whenever the page becomes visible or gets the focus
 * (timers sleep in background tabs and while the computer sleeps). Listeners and the timer
 * end with the calling component or effect scope.
 */
export function useLocalToday(): Readonly<Ref<string>> {
  const today = ref(toLocalDate());
  let timer: ReturnType<typeof setTimeout> | undefined;

  const refresh = (): void => {
    const now = new Date();
    today.value = toLocalDate(now);
    clearTimeout(timer);
    timer = setTimeout(refresh, msUntilNextDay(now) + AFTER_MIDNIGHT_MS);
  };
  const onVisibilityChange = (): void => {
    if (document.visibilityState !== 'hidden') refresh();
  };

  refresh();
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', refresh);
  onScopeDispose(() => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('focus', refresh);
  });

  return readonly(today);
}
