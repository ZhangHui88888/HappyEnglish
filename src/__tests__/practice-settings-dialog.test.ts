import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { defineComponent, h, nextTick, ref, type Ref } from 'vue';
import { provideSessionHold } from 'src/composables/practice/sessions/useSessionHold';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import PracticeSettingsDialog from 'src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue';
import type { PracticeSettingsField } from 'src/pages/practice-session/shared/settings/settings-scope';
import type { PracticeSettingsTab } from 'src/pages/practice-session/shared/settings/settings-tabs';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

/** jsdom has no ResizeObserver; PrimeVue's tab list observes its ink bar with one. */
class ResizeObserverStub {
  observe = (): void => undefined;
  unobserve = (): void => undefined;
  disconnect = (): void => undefined;
}

const mounted: MountedPractice[] = [];
let warn: MockInstance<typeof console.warn>;

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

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

/** Mounts the dialog with `v-model:visible` bound to a ref, as a page does. */
async function openDialog(tab?: PracticeSettingsTab) {
  const visible = ref(true);
  const host = defineComponent({
    name: 'DialogHost',
    setup: () => () =>
      h(PracticeSettingsDialog, {
        visible: visible.value,
        ...(tab ? { tab } : {}),
        'onUpdate:visible': (value: boolean) => {
          visible.value = value;
        },
      }),
  });
  mounted.push(mountPractice(host));
  await flushPromises();
  return visible;
}

const dialog = () => document.body.querySelector<HTMLElement>('.p-dialog');
const tabButtons = () => [...document.body.querySelectorAll<HTMLElement>('[role="tab"]')];
const activeTab = () => document.body.querySelector('[role="tab"][aria-selected="true"]');

/** The settings row whose label reads `label`. */
function field(label: string): HTMLElement {
  const row = [...document.body.querySelectorAll<HTMLElement>('.settings-field')].find(
    (candidate) => candidate.querySelector('.settings-field__label')?.textContent?.trim() === label,
  );
  if (!row) throw new Error(`No settings row "${label}"`);
  return row;
}

const switchOf = (label: string) =>
  field(label).querySelector<HTMLInputElement>('input[role="switch"]');

function choose(label: string, option: string): void {
  const button = [...field(label).querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => candidate.textContent?.trim() === option,
  );
  if (!button) throw new Error(`No option "${option}" in "${label}"`);
  button.click();
}

function pressOn(target: Element | null, key: string): void {
  target?.dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }),
  );
}

async function openTab(name: string): Promise<void> {
  tabButtons()
    .find((tab) => tab.textContent?.trim() === name)
    ?.click();
  await flushPromises();
}

describe('PracticeSettingsDialog', () => {
  it('renders nothing while it is closed', async () => {
    const visible = ref(false);
    const host = defineComponent({
      name: 'ClosedHost',
      setup: () => () => h(PracticeSettingsDialog, { visible: visible.value }),
    });
    mounted.push(mountPractice(host));
    await flushPromises();
    expect(dialog()).toBeNull();
  });

  it('shows the title, the five tabs and the answering tab by default', async () => {
    await openDialog();
    expect(dialog()?.textContent).toContain('Practice settings');
    expect(tabButtons().map((tab) => tab.textContent?.trim())).toEqual([
      'Answering',
      'Sound',
      'Display',
      'Review',
      'Shortcuts',
    ]);
    expect(activeTab()?.textContent?.trim()).toBe('Answering');
    expect(dialog()?.textContent).toContain('Changes take effect and are saved right away.');
    expect(field('Wrong-word loop').textContent).toContain('until you get it right twice in a row');
  });

  it('opens on the tab it is given and switches tabs on click', async () => {
    await openDialog('display');
    expect(activeTab()?.textContent?.trim()).toBe('Display');
    expect(switchOf('Study mode (show the word)')).not.toBeNull();
    await openTab('Sound');
    expect(activeTab()?.textContent?.trim()).toBe('Sound');
    expect(() => field('Study mode (show the word)')).toThrow();
    expect(switchOf('Key sounds')).not.toBeNull();
  });

  it('closes on Escape, before anything else that listens for it', async () => {
    const visible = await openDialog();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', cancelable: true }),
    );
    await nextTick();
    expect(visible.value).toBe(false);
  });

  it('localises every label (German)', async () => {
    const host = defineComponent({
      name: 'GermanHost',
      setup: () => () => h(PracticeSettingsDialog, { visible: true }),
    });
    mounted.push(mountPractice(host, { locale: 'de-DE' }));
    await flushPromises();
    expect(dialog()?.textContent).toContain('Übungseinstellungen');
    expect(tabButtons().map((tab) => tab.textContent?.trim())).toContain('Tastenkürzel');
  });
});

describe('answering tab', () => {
  it('writes every switch to the answer section', async () => {
    await openDialog('answer');
    const store = usePracticePreferencesStore();
    const update = vi.spyOn(store, 'update');
    switchOf('Wrong-word loop')?.click();
    switchOf('Shuffle the words')?.click();
    switchOf('Continuous dictation')?.click();
    await nextTick();
    expect(update).toHaveBeenCalledWith('answer', { wrongLoop: false });
    expect(update).toHaveBeenCalledWith('answer', { shuffle: true });
    expect(store.preferences.answer).toMatchObject({
      wrongLoop: false,
      shuffle: true,
      continuous: true,
    });
  });

  it('disables "keep visible" without correction and the gap without continuous dictation', async () => {
    await openDialog('answer');
    const store = usePracticePreferencesStore();
    const gapInput = () =>
      field('Seconds before submitting').querySelector<HTMLInputElement>('input');
    expect(gapInput()?.disabled).toBe(true);
    switchOf('Correct mistakes before moving on')?.click();
    switchOf('Continuous dictation')?.click();
    await nextTick();
    expect(switchOf('Keep the answer visible while correcting')?.disabled).toBe(true);
    expect(gapInput()?.disabled).toBe(false);
    pressOn(gapInput(), 'ArrowUp');
    await nextTick();
    expect(store.preferences.answer.continuousGapSeconds).toBe(6);
  });

  it('sets speed and plays per word within the shared limits', async () => {
    await openDialog('answer');
    const store = usePracticePreferencesStore();
    const rate = field('Playback speed');
    expect(rate.querySelector('output')?.textContent).toBe('1.00×');
    pressOn(rate.querySelector('[role="slider"]'), 'ArrowRight');
    await nextTick();
    expect(store.preferences.answer.playRate).toBe(1.05);
    expect(rate.querySelector('output')?.textContent).toBe('1.05×');
    choose('Plays per word', '3');
    await nextTick();
    expect(store.preferences.answer.playCount).toBe(3);
    const options = field('Plays per word').querySelectorAll('button');
    expect([...options].map((option) => option.textContent?.trim())).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
  });
});

describe('sound tab', () => {
  it('writes the accent to the reader store and the rest to the sound section', async () => {
    await openDialog('sound');
    const store = usePracticePreferencesStore();
    const reader = useReaderStore();
    expect(reader.wordPronunciation).toBe('en-GB');
    choose('Pronunciation', 'American');
    switchOf('Key sounds')?.click();
    switchOf('Pronounce looked-up words')?.click();
    await nextTick();
    expect(reader.wordPronunciation).toBe('en-US');
    expect(store.preferences.sound).toMatchObject({ keySound: true, autoPlayOnLookup: false });
    const volume = field('Sound effect volume');
    expect(volume.querySelector('output')?.textContent).toBe('50%');
    pressOn(volume.querySelector('[role="slider"]'), 'ArrowLeft');
    await nextTick();
    expect(store.preferences.sound.volume).toBe(0.45);
  });

  it('keeps one accent chosen when the chosen one is clicked again', async () => {
    await openDialog('sound');
    choose('Pronunciation', 'British');
    await nextTick();
    expect(useReaderStore().wordPronunciation).toBe('en-GB');
  });
});

describe('display tab', () => {
  it('writes the switches and the text size to the display section', async () => {
    await openDialog('display');
    const store = usePracticePreferencesStore();
    switchOf('Study mode (show the word)')?.click();
    switchOf('IPA while answering')?.click();
    switchOf('Syllable split')?.click();
    choose('Text size', '115%');
    await nextTick();
    expect(store.preferences.display).toMatchObject({
      studyMode: true,
      showPhonetic: true,
      showSyllables: false,
      fontScale: 1.15,
    });
  });
});

describe('PracticeSettingsDialog: what a practice offers (M-16)', () => {
  /** Mounts the dialog with `fields`, inside a provider that records the session holds. */
  async function openWith(fields?: readonly PracticeSettingsField[]) {
    const holds: Array<Readonly<Ref<boolean>>> = [];
    const visible = ref(true);
    const host = defineComponent({
      name: 'ScopedDialogHost',
      setup() {
        provideSessionHold((held) => holds.push(held));
        return () =>
          h(PracticeSettingsDialog, {
            visible: visible.value,
            ...(fields ? { fields } : {}),
            'onUpdate:visible': (value: boolean) => {
              visible.value = value;
            },
          });
      },
    });
    mounted.push(mountPractice(host));
    await flushPromises();
    return { holds, visible };
  }

  const labels = () =>
    [...document.body.querySelectorAll('.settings-field__label')].map((label) =>
      label.textContent?.trim(),
    );

  it('shows only the listed settings and the tabs that have some', async () => {
    await openWith(['answer.autoSubmit', 'answer.playRate', 'sound.volume', 'shortcuts']);
    expect(tabButtons().map((tab) => tab.textContent?.trim())).toEqual([
      'Answering',
      'Sound',
      'Shortcuts',
    ]);
    expect(labels()).toEqual(['Submit automatically', 'Playback speed']);
    await openTab('Sound');
    expect(labels()).toEqual(['Sound effect volume']);
  });

  it('opens on the first offered tab when the asked one is not offered', async () => {
    await openWith(['sound.accent']);
    expect(activeTab()?.textContent?.trim()).toBe('Sound');
    expect(labels()).toEqual(['Pronunciation']);
  });

  it('holds the session behind it while it is open', async () => {
    const { holds, visible } = await openWith();
    expect(holds.map((held) => held.value)).toEqual([true]);
    visible.value = false;
    await flushPromises();
    expect(holds.map((held) => held.value)).toEqual([false]);
  });

  it('names the step buttons of its number fields and the actions of shortcut rows (W-19)', async () => {
    usePracticePreferencesStore().setShortcut('word.replay', 'Ctrl+K');
    await openWith(['answer.continuousGapSeconds', 'shortcuts']);
    const steps = [...field('Seconds before submitting').querySelectorAll('button')];
    expect(steps.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Increase',
      'Decrease',
    ]);
    expect(steps.every((button) => button.getAttribute('aria-hidden') === 'false')).toBe(true);
    await openTab('Shortcuts');
    const row = document.body.querySelector('[data-action="word.replay"]');
    expect(row?.querySelector('.shortcut-row__clear')?.getAttribute('aria-label')).toBe(
      'Remove the shortcut of “Replay the word”',
    );
    expect(row?.querySelector('.shortcut-row__reset')?.getAttribute('aria-label')).toBe(
      'Reset “Replay the word” to its default',
    );
  });
});
