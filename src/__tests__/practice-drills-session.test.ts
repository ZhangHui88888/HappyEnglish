import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import DrillSessionView from 'src/pages/practice-session/drill/DrillSessionView.vue';
import { drillRunKey } from 'src/pages/practice-session/drill/drill-run';
import type * as ApiClient from 'src/services/api-client';
import { ApiError, apiRequest } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { generateDrillItems } from 'src/services/practice/drills/drill-generator';
import type { DrillItem } from 'src/services/practice/drills/drill-types';
import { hasRun, releaseRun } from 'src/services/practice/shared/active-runs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { toLocalDate } from 'src/utils/practice-dates';
import { makeSession } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

const speech = vi.hoisted(() => ({
  plays: [] as Array<{ url: string; options: unknown }>,
  /** Results of the next plays; 'ended' when empty. */
  results: [] as string[],
  errorCode: '',
  prefetched: [] as string[][],
}));
const confirmRequire = vi.hoisted(() => vi.fn());

vi.mock('src/composables/practice/sessions/useSpeechPlayer', async () => {
  const { ref } = await import('vue');
  return {
    useSpeechPlayer: () => {
      const lastErrorCode = ref('');
      return {
        play: (url: string, options?: unknown) => {
          speech.plays.push({ url, options });
          const result = speech.results.shift() ?? 'ended';
          lastErrorCode.value = result === 'error' ? speech.errorCode : '';
          return Promise.resolve(result);
        },
        stop: () => undefined,
        prefetch: (urls: string[]) => {
          speech.prefetched.push(urls);
        },
        isPlaying: ref(false),
        lastErrorCode,
      };
    },
  };
});
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: confirmRequire, close: vi.fn() }),
}));
vi.mock('src/services/practice-api', () => ({
  PracticeApi: {
    startActivitySession: vi.fn(),
    startSession: vi.fn(),
    postAttempts: vi.fn(),
    setFavorite: vi.fn(),
    setMastery: vi.fn(),
  },
  practiceSpeechUrl: vi.fn((text: string, accent: string) => `speech:${accent}:${text}`),
}));
// Only the speech service health check goes through `apiRequest`; `ApiError` stays real.
vi.mock('src/services/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  apiRequest: vi.fn(),
}));
vi.mock('src/services/practice/drills/drill-generator', () => ({ generateDrillItems: vi.fn() }));
// The settings dialog belongs to walkman-settings-ui (tested there); here only its contract.
vi.mock('src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'DrillSettingsStub',
      props: { visible: Boolean, tab: { type: String, default: '' } },
      emits: ['update:visible'],
      setup(props, { emit }) {
        return () =>
          props.visible
            ? h('div', { class: 'settings-stub', 'data-tab': props.tab, role: 'dialog' }, [
                h('button', { onClick: () => emit('update:visible', false) }, 'Close settings'),
              ])
            : null;
      },
    }),
  };
});

const ITEMS: readonly DrillItem[] = [
  { answer: '17', accepted: ['17'], spoken: 'seventeen', hint: 'number' },
  {
    answer: '£12.50',
    accepted: ['£12.50', '£12.5', '12.50', '12.5'],
    spoken: 'twelve pounds fifty',
    hint: 'price',
  },
  {
    answer: '1,250',
    accepted: ['1,250', '1250'],
    spoken: 'one thousand two hundred and fifty',
    hint: 'number',
  },
];
const ROUTE = { path: '/practice/session/drill', query: { type: 'numbers', count: '3' } };
const RUN_KEY = drillRunKey('numbers', 3);
const SEEDED_QUERY = { ...ROUTE.query, seed: '42' };
const SEEDED_KEY = drillRunKey('numbers', 3, 42);
const ROUND_STORAGE_KEY = `happyenglish-practice-drill-round:${SEEDED_KEY}`;

const startActivity = vi.mocked(PracticeApi.startActivitySession);
const generate = vi.mocked(generateDrillItems);
const health = vi.mocked(apiRequest);

const views: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

async function mountDrill(query: Record<string, string> = ROUTE.query): Promise<MountedPractice> {
  const view = mountPractice(DrillSessionView, { route: { path: ROUTE.path, query } });
  views.push(view);
  await flushPromises();
  return view;
}

function answerInput(host: HTMLElement): HTMLInputElement {
  const input = host.querySelector<HTMLInputElement>('.drill-run__input');
  if (!input) throw new Error('no answer input');
  return input;
}

async function type(host: HTMLElement, text: string): Promise<void> {
  const input = answerInput(host);
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

async function press(host: HTMLElement, key: string, init: KeyboardEventInit = {}): Promise<void> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  answerInput(host).dispatchEvent(event);
  await flushPromises();
}

async function click(host: HTMLElement, text: string): Promise<void> {
  const button = [...host.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  if (!button) throw new Error(`no button "${text}"`);
  button.click();
  await flushPromises();
}

const textOf = (host: HTMLElement, selector: string): string =>
  host.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

/**
 * What a reload does to a seeded round: the page goes (`pagehide`), the JavaScript with it (the
 * run is gone without being released), the tab's storage stays.
 */
function reload(view: MountedPractice): void {
  window.dispatchEvent(new Event('pagehide'));
  const kept = window.sessionStorage.getItem(ROUND_STORAGE_KEY);
  view.unmount();
  releaseRun(SEEDED_KEY);
  if (kept !== null) window.sessionStorage.setItem(ROUND_STORAGE_KEY, kept);
}

/** Item 1 wrong ("70"), items 2 and 3 right, with Enter between them. */
async function finishWithOneMistake(host: HTMLElement): Promise<void> {
  await type(host, '70');
  await press(host, 'Enter');
  await press(host, 'Enter');
  await type(host, '£12.50');
  await press(host, 'Enter');
  await type(host, '1250');
  await press(host, 'Enter');
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
  speech.plays.length = 0;
  speech.results.length = 0;
  speech.prefetched.length = 0;
  speech.errorCode = '';
  confirmRequire.mockReset();
  generate.mockReset();
  generate.mockImplementation(() => ITEMS.map((item) => ({ ...item })));
  health.mockReset();
  health.mockResolvedValue({ ok: true });
  startActivity.mockReset();
  startActivity.mockResolvedValue({
    session: makeSession({ id: 31, kind: 'drill', mode: 'numbers', isCompleted: true }),
  });
});

afterEach(() => {
  for (const view of views.splice(0)) view.unmount();
  releaseRun(RUN_KEY);
  releaseRun(SEEDED_KEY);
  window.sessionStorage.clear();
  vi.useRealTimers();
  const messages = warn.mock.calls.map((call) => String(call[0]));
  warn.mockRestore();
  expect(messages.filter((message) => /intlify|Vue warn/.test(message))).toEqual([]);
});

describe('drill session', () => {
  it('plays the first item with the play preferences and the reader accent', async () => {
    usePracticePreferencesStore().update('answer', { playRate: 0.8, playCount: 2 });
    const { host } = await mountDrill();
    expect(generate).toHaveBeenCalledWith(
      'numbers',
      3,
      expect.objectContaining({ accent: 'en-GB' }),
    );
    expect(speech.plays).toEqual([
      { url: 'speech:en-GB:seventeen', options: { rate: 0.8, times: 2 } },
    ]);
    expect(speech.prefetched).toEqual([
      ['speech:en-GB:twelve pounds fifty', 'speech:en-GB:one thousand two hundred and fifty'],
    ]);
    expect(textOf(host, '.practice-session-shell__title')).toBe('Numbers and money');
    expect(textOf(host, '.practice-session-shell__progress-label')).toBe('0 / 3');
    expect(textOf(host, '.drill-prompt__hint')).toBe('Number');
    expect(health).toHaveBeenCalledWith('/tts/health');
  });

  it('gives the answer input the attributes of SPEC 6.9', async () => {
    const { host } = await mountDrill();
    const input = answerInput(host);
    expect(input.type).toBe('text');
    expect(input.getAttribute('lang')).toBe('en');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.hasAttribute('name')).toBe(false);
    expect(input.closest('form')).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('submits a right answer by itself and moves on after a moment', async () => {
    vi.useFakeTimers();
    const { host } = await mountDrill();
    await type(host, '17');
    expect(host.querySelector('.drill-reveal--correct')).not.toBeNull();
    expect(textOf(host, '.drill-reveal__answer')).toBe('17');
    expect(answerInput(host).readOnly).toBe(true);
    expect(answerInput(host).classList).toContain('drill-run__input--correct');

    vi.advanceTimersByTime(800);
    await flushPromises();
    expect(textOf(host, '.drill-prompt__hint')).toBe('Price');
    expect(textOf(host, '.practice-session-shell__progress-label')).toBe('1 / 3');
    expect(answerInput(host).value).toBe('');
    expect(speech.plays.at(-1)?.url).toBe('speech:en-GB:twelve pounds fifty');
  });

  it('accepts the other written forms of an item', async () => {
    const { host } = await mountDrill();
    await type(host, '17');
    await press(host, 'Enter');
    await type(host, '12.5');
    expect(host.querySelector('.drill-reveal--correct')).not.toBeNull();
    expect(textOf(host, '.drill-reveal__answer')).toBe('£12.50');
  });

  it('checks an answer on Enter and shows what was said when it is wrong', async () => {
    usePracticePreferencesStore().update('answer', { autoSubmit: false });
    const { host } = await mountDrill();
    await type(host, '17');
    expect(host.querySelector('.drill-reveal')).toBeNull();
    await type(host, '70');
    await press(host, 'Enter');
    const reveal = textOf(host, '.drill-reveal');
    expect(host.querySelector('.drill-reveal--wrong')).not.toBeNull();
    expect(reveal).toContain('Wrong');
    expect(textOf(host, '.drill-reveal__given')).toBe('70');
    expect(textOf(host, '.drill-reveal__spoken')).toBe('seventeen');

    // A wrong answer waits for Enter.
    await press(host, 'Enter');
    expect(textOf(host, '.drill-prompt__hint')).toBe('Price');
    await type(host, '12.05');
    await press(host, 'Enter');
    expect(textOf(host, '.drill-reveal__also')).toBe('Also accepted: £12.5 · 12.50 · 12.5');
  });

  it('replays with Tab and gives up with ArrowDown', async () => {
    const { host } = await mountDrill();
    await press(host, 'Tab');
    expect(speech.plays.map((play) => play.url)).toEqual([
      'speech:en-GB:seventeen',
      'speech:en-GB:seventeen',
    ]);
    await press(host, 'ArrowDown');
    expect(host.querySelector('.drill-reveal--wrong')).not.toBeNull();
    expect(textOf(host, '.drill-reveal__given')).toBe('No answer');
    await press(host, 'ArrowDown');
    expect(textOf(host, '.practice-session-shell__progress-label')).toBe('1 / 3');
  });

  it('opens the practice settings on the answering tab, without shortcuts behind it', async () => {
    const { host } = await mountDrill();
    expect(host.querySelector('.settings-stub')).toBeNull();
    host.querySelector<HTMLButtonElement>('button[aria-label="Practice settings"]')?.click();
    await flushPromises();
    expect(host.querySelector('.settings-stub')?.getAttribute('data-tab')).toBe('answer');
    await press(host, 'Tab');
    expect(speech.plays).toHaveLength(1);

    await click(host, 'Close settings');
    expect(host.querySelector('.settings-stub')).toBeNull();
    // The answer box gets the focus back, not the gear button the dialog returns it to.
    expect(document.activeElement).toBe(answerInput(host));
    await press(host, 'Tab');
    expect(speech.plays).toHaveLength(2);
  });

  it('waits for the input method to finish before checking', async () => {
    const { host } = await mountDrill();
    const input = answerInput(host);
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    await flushPromises();
    expect(textOf(host, '.drill-run__ime')).toContain('input method');

    await type(host, '17');
    await press(host, 'Enter', { isComposing: true });
    expect(host.querySelector('.drill-reveal')).toBeNull();

    input.dispatchEvent(new CompositionEvent('compositionend'));
    await flushPromises();
    expect(host.querySelector('.drill-run__ime')).toBeNull();
    expect(host.querySelector('.drill-reveal--correct')).not.toBeNull();
  });

  it('asks for a tap when autoplay is refused', async () => {
    speech.results.push('blocked');
    const { host } = await mountDrill();
    expect(textOf(host, '.drill-prompt__unlock')).toBe('Click or tap to enable sound');
    await click(host, 'Click or tap to enable sound');
    expect(speech.plays).toHaveLength(2);
    expect(host.querySelector('.drill-prompt__unlock')).toBeNull();
  });

  it('offers retry and skip when the audio fails; a skipped item is not scored', async () => {
    speech.results.push('error', 'error');
    speech.errorCode = 'tts_unavailable';
    const { host } = await mountDrill();
    expect(textOf(host, '.drill-prompt__error')).toContain('The audio could not be played.');
    expect(textOf(host, '.drill-prompt__error-detail')).toContain('Kokoro TTS');
    await click(host, 'Retry');
    expect(speech.plays).toHaveLength(2);
    await click(host, 'Skip');
    expect(textOf(host, '.practice-session-shell__progress-label')).toBe('1 / 3');
    expect(textOf(host, '.drill-prompt__hint')).toBe('Price');

    await type(host, '£12.50');
    await press(host, 'Enter');
    await type(host, '1250');
    await press(host, 'Enter');
    expect(startActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        totalItems: 3,
        correctItems: 2,
        wrongItems: 0,
        meta: { skippedItems: 1, missed: ['17'] },
      }),
    );
    expect(textOf(host, '.drill-summary__accuracy-value')).toBe('100%');
  });

  it('warns when the speech service is down', async () => {
    health.mockResolvedValue({ ok: false });
    const { host } = await mountDrill();
    expect(textOf(host, '.drill-run__banner')).toContain('Kokoro TTS');
  });

  it('stores the finished run once and shows the summary', async () => {
    const { host, unmount } = await mountDrill();
    await finishWithOneMistake(host);

    expect(textOf(host, '.drill-summary__title')).toBe('Drill complete');
    expect(textOf(host, '.drill-summary__accuracy-value')).toBe('67%');
    expect(textOf(host, '.drill-missed')).toContain('seventeen');
    expect(textOf(host, '.drill-missed__given')).toBe('Your answer 70');
    expect(textOf(host, '.drill-save-status')).toBe('Result saved');
    expect(startActivity).toHaveBeenCalledTimes(1);
    expect(startActivity).toHaveBeenCalledWith({
      kind: 'drill',
      mode: 'numbers',
      title: 'Numbers and money',
      localDate: toLocalDate(),
      activeMs: expect.any(Number) as number,
      isCompleted: true,
      totalItems: 3,
      completedItems: 3,
      correctItems: 2,
      wrongItems: 1,
      meta: { skippedItems: 0, missed: ['17'] },
    });

    // The view re-created on the same URL finds the finished run: nothing is stored again.
    unmount();
    const again = await mountDrill();
    expect(textOf(again.host, '.drill-summary__title')).toBe('Drill complete');
    expect(startActivity).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(PracticeApi.postAttempts).not.toHaveBeenCalled();
    expect(PracticeApi.setFavorite).not.toHaveBeenCalled();
    expect(PracticeApi.setMastery).not.toHaveBeenCalled();
  });

  it('shows a failed save and retries it', async () => {
    startActivity.mockRejectedValueOnce(new ApiError('offline', 0, 'network'));
    const { host } = await mountDrill();
    await finishWithOneMistake(host);
    expect(textOf(host, '.drill-save-status')).toContain('Cannot reach the server.');
    await click(host, 'Retry');
    expect(startActivity).toHaveBeenCalledTimes(2);
    expect(textOf(host, '.drill-save-status')).toBe('Result saved');
  });

  it('practises the missed items again as a subset run, or starts a new drill', async () => {
    const { host } = await mountDrill();
    await finishWithOneMistake(host);
    await click(host, 'Practice these again');
    expect(textOf(host, '.practice-session-shell__progress-label')).toBe('0 / 1');
    expect(speech.plays.at(-1)?.url).toBe('speech:en-GB:seventeen');
    await type(host, '17');
    await press(host, 'Enter');
    expect(startActivity).toHaveBeenLastCalledWith(
      expect.objectContaining({
        totalItems: 1,
        meta: { skippedItems: 0, missed: [], subset: true },
      }),
    );

    await click(host, 'New drill');
    expect(generate).toHaveBeenCalledTimes(2);
    expect(textOf(host, '.practice-session-shell__progress-label')).toBe('0 / 3');
  });

  it('keeps the run when the view is re-created on the same URL', async () => {
    const first = await mountDrill();
    await type(first.host, '70');
    await press(first.host, 'Enter');
    first.unmount();
    expect(hasRun(RUN_KEY)).toBe(true);

    const second = await mountDrill();
    expect(textOf(second.host, '.drill-reveal__given')).toBe('70');
    expect(speech.plays).toHaveLength(1);
    await press(second.host, 'Enter');
    expect(textOf(second.host, '.practice-session-shell__progress-label')).toBe('1 / 3');
  });

  it('restores a running round after a reload of its URL', async () => {
    const first = await mountDrill(SEEDED_QUERY);
    // The first items of a round with a seed come from that seed.
    const [, , options] = generate.mock.calls[0] ?? [];
    expect(options?.random).not.toBe(Math.random);
    await type(first.host, '70');
    await press(first.host, 'Enter');
    await press(first.host, 'Enter');
    await type(first.host, '£1');
    reload(first);

    const second = await mountDrill(SEEDED_QUERY);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(textOf(second.host, '.practice-session-shell__progress-label')).toBe('1 / 3');
    expect(answerInput(second.host).value).toBe('£1');
    expect(speech.plays.at(-1)?.url).toBe('speech:en-GB:twelve pounds fifty');
    await type(second.host, '£12.50');
    await press(second.host, 'Enter');
    await type(second.host, '1250');
    await press(second.host, 'Enter');
    expect(textOf(second.host, '.drill-summary__accuracy-value')).toBe('67%');
    expect(startActivity).toHaveBeenCalledWith(
      expect.objectContaining({ totalItems: 3, correctItems: 2, wrongItems: 1 }),
    );
  });

  it('shows a restored summary and stores it only when it was not stored yet', async () => {
    startActivity.mockRejectedValueOnce(new ApiError('offline', 0, 'network'));
    const first = await mountDrill(SEEDED_QUERY);
    await finishWithOneMistake(first.host);
    expect(textOf(first.host, '.drill-save-status')).toContain('Cannot reach the server.');
    reload(first);

    const second = await mountDrill(SEEDED_QUERY);
    expect(textOf(second.host, '.drill-summary__title')).toBe('Drill complete');
    expect(startActivity).toHaveBeenCalledTimes(2);
    expect(textOf(second.host, '.drill-save-status')).toBe('Result saved');
    reload(second);

    const third = await mountDrill(SEEDED_QUERY);
    expect(textOf(third.host, '.drill-summary__title')).toBe('Drill complete');
    expect(startActivity).toHaveBeenCalledTimes(2);
  });

  it('forgets the kept round when the drill is left, and keeps none without a seed', async () => {
    const { host, router } = await mountDrill(SEEDED_QUERY);
    await type(host, '17');
    expect(window.sessionStorage.getItem(ROUND_STORAGE_KEY)).not.toBeNull();
    await router.push('/practice/drills');
    expect(window.sessionStorage.getItem(ROUND_STORAGE_KEY)).toBeNull();

    const plain = await mountDrill();
    await type(plain.host, '17');
    expect(window.sessionStorage.length).toBe(0);
  });

  it('confirms before leaving an unfinished drill and then ends the run', async () => {
    const { host, router, unmount } = await mountDrill();
    await type(host, '17');
    host.querySelector<HTMLButtonElement>('.practice-session-shell__exit')?.click();
    expect(confirmRequire).toHaveBeenCalledWith(
      expect.objectContaining({ group: 'practice', header: 'Leave this drill?' }),
    );
    const [options] = confirmRequire.mock.calls[0] as [{ accept: () => void }];
    options.accept();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/practice/drills');
    unmount();
    expect(hasRun(RUN_KEY)).toBe(false);
  });

  it('leaves at once when nothing was answered yet', async () => {
    const { host, router } = await mountDrill();
    host.querySelector<HTMLButtonElement>('.practice-session-shell__exit')?.click();
    await flushPromises();
    expect(confirmRequire).not.toHaveBeenCalled();
    expect(router.currentRoute.value.path).toBe('/practice/drills');
  });

  it('explains an unknown drill and links back to the drills', async () => {
    const { host, push } = await mountDrill({ type: 'words', count: '10' });
    expect(textOf(host, '.drill-session-unknown')).toContain('This drill does not exist.');
    expect(generate).not.toHaveBeenCalled();
    await click(host, 'Back to drills');
    expect(push).toHaveBeenCalledWith('/practice/drills');
  });
});
