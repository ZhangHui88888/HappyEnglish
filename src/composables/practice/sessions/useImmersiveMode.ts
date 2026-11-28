/**
 * Browser fullscreen and Esc handling for the immersive session shell. While `active` is
 * true the page asks for fullscreen (refusals fall back silently to the overlay alone); Esc
 * (through the shared overlay close stack) and leaving the browser fullscreen call `onLeave`.
 * A shell re-created by a layout switch adopts the running fullscreen instead of dropping it.
 */
import { onScopeDispose, watch, type Ref } from 'vue';
import { useOverlayCloseStack } from 'src/composables/useOverlayCloseStack';

/** Fullscreen was started by an immersive shell (and not by the user or the reader). */
let ownsFullscreen = false;
let activeShells = 0;

const currentFullscreen = (): Element | null => document.fullscreenElement ?? null;

async function enterFullscreen(): Promise<boolean> {
  if (currentFullscreen()) return ownsFullscreen;
  const root = document.documentElement;
  if (typeof root.requestFullscreen !== 'function') return false;
  try {
    await root.requestFullscreen();
    ownsFullscreen = true;
    return true;
  } catch {
    // Refused (no user gesture, embedded frame): the full-window overlay is the fallback.
    return false;
  }
}

/** Ends the shells' fullscreen once no immersive shell is left (checked after a remount). */
function releaseFullscreenLater(): void {
  setTimeout(() => {
    if (activeShells > 0 || !ownsFullscreen) return;
    ownsFullscreen = false;
    if (currentFullscreen()) {
      document.exitFullscreen().catch(() => {
        // The browser may already be leaving fullscreen on its own.
      });
    }
  }, 0);
}

export function useImmersiveMode(active: Ref<boolean>, onLeave: () => void): void {
  let counted = false;
  let inFullscreen = false;

  async function activate(): Promise<void> {
    counted = true;
    activeShells += 1;
    const entered = await enterFullscreen();
    if (counted) inFullscreen = entered;
    else if (entered) releaseFullscreenLater();
  }

  function deactivate(): void {
    if (!counted) return;
    counted = false;
    inFullscreen = false;
    activeShells -= 1;
    releaseFullscreenLater();
  }

  function onFullscreenChange(): void {
    if (currentFullscreen() || !inFullscreen) return;
    inFullscreen = false;
    ownsFullscreen = false;
    if (active.value) onLeave();
  }

  watch(
    active,
    (value) => {
      if (value && !counted) void activate();
      else if (!value) deactivate();
    },
    { immediate: true },
  );
  document.addEventListener('fullscreenchange', onFullscreenChange);
  useOverlayCloseStack({ isOpen: active, onClose: onLeave });
  onScopeDispose(() => {
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    deactivate();
  });
}
