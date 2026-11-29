import { describe, expect, it } from 'vitest';
import {
  INITIAL_CHROME_SCROLL_STATE,
  nextChromeScrollState,
  type ChromeScrollState,
} from 'src/composables/layout/useMobileAutoHideChrome';

/** Feeds a series of scroll positions and returns the final state. */
function scrollThrough(positions: number[], from = INITIAL_CHROME_SCROLL_STATE): ChromeScrollState {
  return positions.reduce((state, top) => nextChromeScrollState(state, top), from);
}

describe('nextChromeScrollState', () => {
  it('keeps the chrome while the reader is near the top', () => {
    expect(scrollThrough([10, 30, 48]).hidden).toBe(false);
  });

  it('hides the chrome after scrolling down past the threshold', () => {
    expect(scrollThrough([60, 100, 140]).hidden).toBe(true);
  });

  it('ignores a small scroll in the other direction', () => {
    const down = scrollThrough([100, 200, 300]);
    expect(nextChromeScrollState(down, 290).hidden).toBe(true);
  });

  it('shows the chrome again after scrolling up past the threshold', () => {
    const down = scrollThrough([100, 200, 300]);
    expect(scrollThrough([290, 280, 270], down).hidden).toBe(false);
  });

  it('measures the distance from where the direction last changed', () => {
    const up = scrollThrough([100, 200, 300, 250]);
    expect(up.hidden).toBe(false);
    // 20px back down from 250 is not enough, 24px is.
    expect(nextChromeScrollState(up, 270).hidden).toBe(false);
    expect(scrollThrough([270, 274], up).hidden).toBe(true);
  });

  it('shows the chrome when a jump lands at the top (new chapter)', () => {
    const down = scrollThrough([100, 400, 900]);
    expect(nextChromeScrollState(down, 0).hidden).toBe(false);
  });

  it('never hides when the content is too short to scroll far', () => {
    const state = [60, 100, 140].reduce(
      (current, top) => nextChromeScrollState(current, top, false),
      INITIAL_CHROME_SCROLL_STATE,
    );
    expect(state.hidden).toBe(false);
  });

  it('still shows the chrome on the way up when hiding is no longer allowed', () => {
    const down = scrollThrough([100, 200, 300]);
    const up = [290, 270].reduce(
      (current, top) => nextChromeScrollState(current, top, false),
      down,
    );
    expect(up.hidden).toBe(false);
  });

  it('keeps the state when the position does not change', () => {
    const down = scrollThrough([100, 200, 300]);
    expect(nextChromeScrollState(down, 300)).toEqual(down);
  });
});
