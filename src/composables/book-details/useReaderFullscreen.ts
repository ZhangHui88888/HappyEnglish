import { onScopeDispose, readonly, ref } from 'vue';

/** 临时隐藏阅读外壳，不改变用户保存的侧栏设置。 */
export function useReaderFullscreen() {
  const isActive = ref(false);
  const isPending = ref(false);
  const root = document.documentElement;
  let ownsFullscreen = false;

  function restoreLayout() {
    isActive.value = false;
    root.removeAttribute('data-reader-fullscreen');
  }

  async function releaseFullscreen() {
    if (ownsFullscreen && document.fullscreenElement === root) {
      ownsFullscreen = false;
      // 页面切换或浏览器原生退出可能已结束全屏，布局恢复无需等待浏览器。
      await document.exitFullscreen().catch(() => undefined);
    }
  }

  async function exit() {
    restoreLayout();
    await releaseFullscreen();
  }

  async function toggle() {
    if (isActive.value) return exit();
    if (isPending.value) return;
    isActive.value = true;
    root.setAttribute('data-reader-fullscreen', '');
    if (document.fullscreenElement || !root.requestFullscreen) return;
    isPending.value = true;
    ownsFullscreen = true;
    try {
      await root.requestFullscreen();
      // 等待浏览器授权期间可能已按 Escape 或离开阅读页面。
      if (!isActive.value) await releaseFullscreen();
    } catch {
      // 不支持原生全屏的嵌入式浏览器仍提供无侧栏的沉浸布局。
      ownsFullscreen = false;
    } finally {
      isPending.value = false;
    }
  }

  function onFullscreenChange() {
    if (ownsFullscreen && !document.fullscreenElement) {
      ownsFullscreen = false;
      restoreLayout();
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isActive.value) void exit();
  }

  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('keydown', onKeydown);
  onScopeDispose(() => {
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    document.removeEventListener('keydown', onKeydown);
    void exit();
  });

  return { isActive: readonly(isActive), isPending: readonly(isPending), toggle };
}
