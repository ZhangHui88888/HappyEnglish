import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
import { useUiStore } from 'src/stores/ui';

/** 同一方向连续滚动超过这个距离才切换，避免手指微动导致导航闪烁。 */
const TOGGLE_DISTANCE = 24;
/** 离顶部这么近时始终展开导航。 */
const TOP_ZONE = 48;
/** 切换后短暂忽略滚动：导航收起/展开会改变滚动区高度。 */
const SETTLE_MS = 320;
/**
 * 可滚动距离不足这个值时不收起：收起会让滚动区变高，短章节会因此被夹回顶部，
 * 导航就在“收起 / 展开”之间来回跳。
 */
const MIN_SCROLL_ROOM = 400;

export interface ChromeScrollState {
  hidden: boolean;
  /** 最近一次改变方向时的 scrollTop。 */
  anchor: number;
  last: number;
  direction: -1 | 0 | 1;
}

export const INITIAL_CHROME_SCROLL_STATE: ChromeScrollState = {
  hidden: false,
  anchor: 0,
  last: 0,
  direction: 0,
};

/**
 * 根据一次滚动位置更新收起状态：向下滚过阈值收起，向上滚过阈值或回到顶部展开。
 * `canHide` 为 false 时（内容太短）只会展开，不会收起。纯函数，便于测试。
 */
export function nextChromeScrollState(
  state: ChromeScrollState,
  top: number,
  canHide = true,
): ChromeScrollState {
  let direction = state.direction;
  if (top > state.last) direction = 1;
  else if (top < state.last) direction = -1;
  const anchor = direction === state.direction ? state.anchor : state.last;

  let hidden = state.hidden;
  if (top <= TOP_ZONE) hidden = false;
  else if (direction === 1 && top - anchor >= TOGGLE_DISTANCE) hidden = canHide || hidden;
  else if (direction === -1 && anchor - top >= TOGGLE_DISTANCE) hidden = false;

  return { hidden, anchor, last: top, direction };
}

/**
 * 手机端沉浸阅读：正文向下滚动时收起顶栏、工具栏和底部导航，向上滚动时恢复。
 * 返回的 `hidden` 供页面收起自己的工具栏；外壳通过 ui store 读取同一状态。
 */
export function useMobileAutoHideChrome(scrollElement: Ref<HTMLElement | null>): {
  hidden: Ref<boolean>;
} {
  const ui = useUiStore();
  const hidden = ref(false);
  let state = INITIAL_CHROME_SCROLL_STATE;
  let settleUntil = 0;

  const onScroll = (event: Event) => {
    const element = event.currentTarget as HTMLElement;
    const top = element.scrollTop;
    if (performance.now() < settleUntil) {
      state = { ...state, anchor: top, last: top };
      return;
    }
    const canHide = element.scrollHeight - element.clientHeight >= MIN_SCROLL_ROOM;
    state = nextChromeScrollState(state, top, canHide);
    if (state.hidden === hidden.value) return;
    hidden.value = state.hidden;
    ui.setMobileChromeHidden(state.hidden);
    settleUntil = performance.now() + SETTLE_MS;
  };

  watch(
    scrollElement,
    (element, previous) => {
      previous?.removeEventListener('scroll', onScroll);
      element?.addEventListener('scroll', onScroll, { passive: true });
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    scrollElement.value?.removeEventListener('scroll', onScroll);
    ui.setMobileChromeHidden(false);
  });

  return { hidden };
}
