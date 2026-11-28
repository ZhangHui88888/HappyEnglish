/**
 * Downloads upcoming practice audio so that playing it starts at once: a complete `fetch()`
 * answer (200) lands in the HTTP cache, which then also serves the element's Range requests.
 */

export interface SpeechPrefetcher {
  /** Replaces the running prefetch with the first three of `urls`, one after another. */
  prefetch: (urls: string[]) => void;
  /** Aborts the running prefetch. */
  stop: () => void;
}

const PREFETCH_LIMIT = 3;

export function createSpeechPrefetcher(): SpeechPrefetcher {
  const fetched = new Set<string>();
  let running: AbortController | null = null;

  async function download(urls: string[], controller: AbortController): Promise<void> {
    for (const url of urls) {
      try {
        const response = await fetch(url, { signal: controller.signal });
        await response.arrayBuffer();
        if (response.ok) fetched.add(url);
      } catch {
        // A failed or aborted prefetch only means the audio loads when it is played.
      }
      if (controller.signal.aborted) return;
    }
    if (running === controller) running = null;
  }

  function stop(): void {
    running?.abort();
    running = null;
  }

  function prefetch(urls: string[]): void {
    stop();
    const pending = urls.slice(0, PREFETCH_LIMIT).filter((url) => !fetched.has(url));
    if (pending.length === 0) return;
    const controller = new AbortController();
    running = controller;
    void download(pending, controller);
  }

  return { prefetch, stop };
}
