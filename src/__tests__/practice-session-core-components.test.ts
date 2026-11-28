import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
  type MockInstance,
} from 'vitest';
import { defineComponent, h, nextTick, ref, type Ref } from 'vue';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import PracticeSpeakButton from 'src/components/practice/PracticeSpeakButton.vue';
import PracticeWordRow from 'src/components/practice/PracticeWordRow.vue';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import { practiceSpeechUrl } from 'src/services/practice-api';
import { useReaderStore } from 'src/stores/reader';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

function mount(...args: Parameters<typeof mountPractice>): MountedPractice {
  const result = mountPractice(...args);
  mounted.push(result);
  return result;
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
});

afterEach(async () => {
  mounted.splice(0).forEach((entry) => entry.unmount());
  await flushPromises();
  resetOverlayCloseStackForTests();
  expect(warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

const shellHost = (immersive: Ref<boolean>, onExit = vi.fn(), progress = 0.25) =>
  defineComponent({
    name: 'ShellHost',
    setup: () => () =>
      h(
        PracticeSessionShell,
        {
          title: 'Chapter 1',
          progress,
          progressLabel: '5 / 20',
          immersive: immersive.value,
          'onUpdate:immersive': (value: boolean) => {
            immersive.value = value;
          },
          onExit,
        },
        {
          actions: () => h('button', { class: 'probe-action' }, 'Settings'),
          default: () => h('p', { class: 'probe-body' }, 'Body'),
          footer: () => h('div', { class: 'probe-footer' }, 'Footer'),
        },
      ),
  });

const pressEscape = () =>
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

describe('PracticeSessionShell', () => {
  it('renders the bar, the progress and the three slots', () => {
    const onExit = vi.fn();
    const { host } = mount(shellHost(ref(false), onExit));
    expect(host.querySelector('h1')?.textContent).toBe('Chapter 1');
    expect(host.querySelector('section')?.getAttribute('aria-label')).toBe('Chapter 1');
    expect(host.querySelector('.probe-action')).not.toBeNull();
    expect(host.querySelector('.practice-session-shell__body .probe-body')).not.toBeNull();
    expect(host.querySelector('.practice-session-shell__footer .probe-footer')).not.toBeNull();
    const bar = host.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('25');
    expect(bar?.getAttribute('aria-valuetext')).toBe('5 / 20');
    expect(bar?.getAttribute('aria-label')).toBe('Progress');
    expect(host.querySelector<HTMLElement>('.practice-session-shell__fill')?.style.width).toBe(
      '25%',
    );
    expect(host.querySelector('.practice-session-shell__progress-label')?.textContent?.trim()).toBe(
      '5 / 20',
    );
    const exit = host.querySelector<HTMLButtonElement>('.practice-session-shell__exit');
    expect(exit?.getAttribute('aria-label')).toBe('Exit');
    exit?.click();
    expect(onExit).toHaveBeenCalledOnce();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('clamps the progress and leaves out what it was not given', () => {
    const { host } = mount(PracticeSessionShell, { props: { title: 'Review', progress: 1.7 } });
    const bar = host.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('100');
    expect(bar?.hasAttribute('aria-valuetext')).toBe(false);
    expect(host.querySelector('.practice-session-shell__footer')).toBeNull();
    expect(host.querySelector('.practice-session-shell__actions')).toBeNull();
    expect(host.querySelector('.practice-session-shell__progress-label')).toBeNull();
    const broken = mount(PracticeSessionShell, {
      props: { title: 'Review', progress: Number.NaN },
    });
    expect(broken.host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
      '0',
    );
  });

  it('becomes a full-window overlay while immersive and leaves it on Escape', async () => {
    const immersive = ref(false);
    const { host } = mount(shellHost(immersive));
    const root = () => host.querySelector('.practice-session-shell');
    expect(root()?.classList.contains('practice-session-shell--immersive')).toBe(false);
    pressEscape();
    expect(immersive.value).toBe(false);

    immersive.value = true;
    await nextTick();
    expect(root()?.classList.contains('practice-session-shell--immersive')).toBe(true);
    pressEscape();
    await nextTick();
    expect(immersive.value).toBe(false);
    expect(root()?.classList.contains('practice-session-shell--immersive')).toBe(false);
  });
});

describe('PracticeSessionShell fullscreen', () => {
  let fullscreenElement: Element | null;
  let request: Mock<() => Promise<void>>;
  let exit: Mock<() => Promise<void>>;

  beforeEach(() => {
    fullscreenElement = null;
    request = vi.fn(() => {
      fullscreenElement = document.documentElement;
      return Promise.resolve();
    });
    exit = vi.fn(() => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: request,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement');
    Reflect.deleteProperty(document, 'exitFullscreen');
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
  });

  it('asks for browser fullscreen and gives it back when immersive ends', async () => {
    const immersive = ref(true);
    mount(shellHost(immersive));
    await flushPromises();
    expect(request).toHaveBeenCalledOnce();
    immersive.value = false;
    await nextTick();
    await flushPromises();
    expect(exit).toHaveBeenCalledOnce();
    expect(fullscreenElement).toBeNull();
  });

  it('leaves immersive when the browser leaves fullscreen (Esc in fullscreen)', async () => {
    const immersive = ref(true);
    mount(shellHost(immersive));
    await flushPromises();
    fullscreenElement = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(immersive.value).toBe(false);
    await flushPromises();
    expect(exit).not.toHaveBeenCalled();
  });

  it('keeps the fullscreen when the shell is re-created by a layout switch', async () => {
    const immersive = ref(true);
    const first = mount(shellHost(immersive));
    await flushPromises();
    first.unmount();
    mount(shellHost(immersive));
    await flushPromises();
    expect(request).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
    expect(fullscreenElement).toBe(document.documentElement);
  });

  it('falls back to the overlay alone when fullscreen is refused', async () => {
    request.mockImplementation(() => Promise.reject(new TypeError('Permissions check failed')));
    const immersive = ref(true);
    const { host } = mount(shellHost(immersive));
    await flushPromises();
    expect(host.querySelector('.practice-session-shell--immersive')).not.toBeNull();
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(immersive.value).toBe(true);
  });

  it('gives the fullscreen back when the shell goes away', async () => {
    const shell = mount(shellHost(ref(true)));
    await flushPromises();
    shell.unmount();
    await flushPromises();
    expect(exit).toHaveBeenCalledOnce();
  });
});

describe('PracticeWordRow', () => {
  it('shows the word, its IPA, its meaning and the row actions', () => {
    const Row = defineComponent({
      name: 'RowHost',
      setup: () => () =>
        h(
          PracticeWordRow,
          { headword: 'apple', phonetic: '/ˈæpl/', meaning: 'n. 苹果' },
          { actions: () => h('button', { class: 'probe-play' }, 'Play') },
        ),
    });
    const { host } = mount(Row);
    expect(host.querySelector('.practice-word-row__headword')?.textContent).toBe('apple');
    expect(host.querySelector('.practice-word-row__headword')?.getAttribute('lang')).toBe('en');
    expect(host.querySelector('.practice-word-row__phonetic')?.textContent).toBe('/ˈæpl/');
    expect(host.querySelector('.practice-word-row__meaning')?.textContent).toBe('n. 苹果');
    expect(host.querySelector('.practice-word-row__actions .probe-play')).not.toBeNull();
  });

  it('masks the spelling and leaves out what it was not given', () => {
    const { host } = mount(PracticeWordRow, { props: { headword: 'apple', masked: true } });
    expect(host.textContent).not.toContain('apple');
    expect(host.querySelector('.practice-word-row__headword')?.textContent).toBe('••••');
    expect(host.querySelector('.practice-word-row__phonetic')).toBeNull();
    expect(host.querySelector('.practice-word-row__meaning')).toBeNull();
    expect(host.querySelector('.practice-word-row__actions')).toBeNull();
  });
});

describe('PracticeSpeakButton', () => {
  /** The elements `play()` was called on, newest last. */
  const played: HTMLMediaElement[] = [];
  let nextPlay: () => Promise<void>;

  beforeEach(() => {
    played.length = 0;
    nextPlay = () => Promise.resolve();
    vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `/speech/${accent}/${text}`);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play(
      this: HTMLMediaElement,
    ) {
      played.push(this);
      return nextPlay();
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  });

  const button = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button')!;

  it('speaks the text with the reader accent', async () => {
    useReaderStore().wordPronunciation = 'en-US';
    const { host } = mount(PracticeSpeakButton, { props: { text: 'give up' } });
    expect(button(host).getAttribute('aria-label')).toBe('Play audio');
    button(host).click();
    await flushPromises();
    expect(practiceSpeechUrl).toHaveBeenCalledWith('give up', 'en-US');
    const [element] = played;
    expect(played).toHaveLength(1);
    expect(element?.src).toContain('/speech/en-US/give%20up');
    expect(button(host).classList.contains('practice-speak-button__button--playing')).toBe(true);
    element?.dispatchEvent(new Event('ended'));
    await flushPromises();
    expect(button(host).classList.contains('practice-speak-button__button--playing')).toBe(false);
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it('asks for a tap when autoplay is refused, and plays on the next click', async () => {
    nextPlay = () => Promise.reject(new DOMException('no gesture', 'NotAllowedError'));
    const { host } = mount(PracticeSpeakButton, { props: { text: 'apple' } });
    button(host).click();
    await flushPromises();
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Click or tap to enable sound');
    nextPlay = () => Promise.resolve();
    button(host).click();
    await flushPromises();
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it('reports audio that cannot be played and clears it for another text', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: '语音服务不可用', code: 'tts_unavailable' }), {
        status: 502,
      }),
    );
    nextPlay = () => Promise.reject(new DOMException('bad source', 'NotSupportedError'));
    const text = ref('apple');
    const Host = defineComponent({
      name: 'SpeakHost',
      setup: () => () => h(PracticeSpeakButton, { text: text.value }),
    });
    const { host } = mount(Host);
    button(host).click();
    await flushPromises();
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      'The audio could not be played.',
    );
    text.value = 'river';
    await nextTick();
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it('does not pass its click on to the row around it', async () => {
    const onRowClick = vi.fn();
    const Host = defineComponent({
      name: 'RowClickHost',
      setup: () => () =>
        h('div', { onClick: onRowClick }, [h(PracticeSpeakButton, { text: 'apple' })]),
    });
    const { host } = mount(Host);
    button(host).click();
    await flushPromises();
    expect(onRowClick).not.toHaveBeenCalled();
  });
});
