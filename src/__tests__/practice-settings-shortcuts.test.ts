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
import { defineComponent, h, nextTick, ref } from 'vue';
import { resetOverlayCloseStackForTests } from 'src/composables/useOverlayCloseStack';
import PracticeSettingsDialog from 'src/pages/practice-session/shared/settings/PracticeSettingsDialog.vue';
import { SHORTCUT_ACTIONS } from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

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

async function openShortcuts(locale = 'en-US') {
  const visible = ref(true);
  const host = defineComponent({
    name: 'ShortcutsHost',
    setup: () => () =>
      h(PracticeSettingsDialog, {
        visible: visible.value,
        tab: 'shortcuts',
        'onUpdate:visible': (value: boolean) => {
          visible.value = value;
        },
      }),
  });
  mounted.push(mountPractice(host, { locale }));
  await flushPromises();
  return visible;
}

const row = (actionId: string) => {
  const element = document.body.querySelector<HTMLElement>(
    `.shortcut-row[data-action="${actionId}"]`,
  );
  if (!element) throw new Error(`No row for ${actionId}`);
  return element;
};
const comboButton = (actionId: string) =>
  row(actionId).querySelector<HTMLButtonElement>('.shortcut-row__combo');
const rowMessage = (actionId: string) =>
  row(actionId).querySelector('.shortcut-row__message')?.textContent?.trim() ?? '';

function key(type: 'keydown' | 'keyup', init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
}

/** Presses `init.key` (with its modifiers) and releases it again. */
async function press(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const down = key('keydown', init);
  key('keyup', init);
  await nextTick();
  return down;
}

async function startCapture(actionId: string): Promise<void> {
  comboButton(actionId)?.click();
  await nextTick();
}

describe('shortcut editor', () => {
  it('lists every action of every scope with its label and current combo', async () => {
    await openShortcuts();
    const scopes = [...document.body.querySelectorAll('.settings-shortcuts__scope')];
    expect(scopes.map((scope) => scope.querySelector('h3')?.textContent?.trim())).toEqual([
      'Word practice',
      'Walkman',
      'Intensive listening: marking',
      'Sentence dictation',
      'Audio playback',
      'Typing practice',
    ]);
    expect(document.body.querySelectorAll('.shortcut-row')).toHaveLength(SHORTCUT_ACTIONS.length);
    expect(row('word.replay').querySelector('.shortcut-row__label')?.textContent).toBe(
      'Replay the word',
    );
    expect(comboButton('word.replay')?.textContent?.trim()).toBe('Tab');
    expect(comboButton('word.markKnown')?.textContent?.trim()).toBe('Ctrl + →');
    expect(comboButton('walkman.favorite')?.textContent?.trim()).toBe('←');
    expect(comboButton('word.reveal')?.textContent?.trim()).toBe('None');
  });

  it('shows fixed actions read-only', async () => {
    await openShortcuts();
    for (const actionId of ['word.submit', 'word.choice1', 'marking.rate3', 'typing.pause']) {
      expect(comboButton(actionId)).toBeNull();
      expect(row(actionId).querySelector('.shortcut-row__lock')?.getAttribute('aria-label')).toBe(
        'Fixed shortcut',
      );
    }
    expect(row('word.choice1').querySelector('kbd')?.textContent).toBe('1');
    expect(row('typing.pause').querySelector('kbd')?.textContent).toBe('Esc');
  });

  it('captures the next key combo and stores it as an override', async () => {
    await openShortcuts();
    const store = usePracticePreferencesStore();
    await startCapture('word.replay');
    expect(comboButton('word.replay')?.textContent?.trim()).toBe('Press keys…');
    expect(comboButton('word.replay')?.getAttribute('aria-pressed')).toBe('true');
    key('keydown', { key: 'Control', ctrlKey: true });
    const down = await press({ key: 'k', code: 'KeyK', ctrlKey: true });
    expect(down.defaultPrevented).toBe(true);
    expect(store.preferences.shortcuts['word.replay']).toBe('Ctrl+K');
    expect(comboButton('word.replay')?.textContent?.trim()).toBe('Ctrl + K');
    expect(row('word.replay').querySelector('.shortcut-row__reset')).not.toBeNull();
  });

  it('captures a lone Alt when it is released without another key', async () => {
    await openShortcuts();
    const store = usePracticePreferencesStore();
    await startCapture('walkman.next');
    key('keydown', { key: 'Alt', altKey: true });
    key('keyup', { key: 'Alt' });
    await nextTick();
    // Alt already pauses the walkman: a duplicate inside the scope.
    expect(rowMessage('walkman.next')).toBe('Alt is already used by “Pause or resume”.');
    expect(store.preferences.shortcuts['walkman.next']).toBeUndefined();
    key('keydown', { key: 'Shift', shiftKey: true });
    key('keyup', { key: 'Shift' });
    await nextTick();
    expect(rowMessage('walkman.next')).toBe(
      'Shift is reserved by the browser or the system. Choose other keys.',
    );
    store.setShortcut('walkman.pause', 'P');
    key('keydown', { key: 'Alt', altKey: true });
    const release = key('keyup', { key: 'Alt' });
    await nextTick();
    expect(release.defaultPrevented).toBe(true);
    expect(store.preferences.shortcuts['walkman.next']).toBe('Alt');
    expect(comboButton('walkman.next')?.textContent?.trim()).toBe('Alt');
  });

  it('cancels the capture on Escape without closing the dialog', async () => {
    const visible = await openShortcuts();
    const store = usePracticePreferencesStore();
    await startCapture('word.favorite');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await nextTick();
    expect(visible.value).toBe(true);
    expect(comboButton('word.favorite')?.textContent?.trim()).toBe('Ctrl + Q');
    expect(store.preferences.shortcuts).toEqual({});
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await nextTick();
    expect(visible.value).toBe(false);
  });

  it('refuses reserved combos and keeps listening', async () => {
    await openShortcuts();
    const store = usePracticePreferencesStore();
    await startCapture('word.toggleList');
    await press({ key: 'e', code: 'KeyE', ctrlKey: true });
    expect(rowMessage('word.toggleList')).toBe(
      'Ctrl + E is reserved by the browser or the system. Choose other keys.',
    );
    expect(store.preferences.shortcuts['word.toggleList']).toBeUndefined();
    expect(comboButton('word.toggleList')?.textContent?.trim()).toBe('Press keys…');
    await press({ key: 'F2', code: 'F2' });
    expect(store.preferences.shortcuts['word.toggleList']).toBe('F2');
    expect(rowMessage('word.toggleList')).toBe('');
  });

  it('refuses a combo already used inside the same scope, but not in another scope', async () => {
    await openShortcuts();
    const store = usePracticePreferencesStore();
    await startCapture('word.replay');
    await press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(rowMessage('word.replay')).toBe('↓ is already used by “Don’t know / continue”.');
    expect(store.preferences.shortcuts['word.replay']).toBeUndefined();
    await press({ key: 'Enter', code: 'Enter' });
    expect(rowMessage('word.replay')).toBe('Enter is already used by “Submit the answer”.');
    await startCapture('walkman.favorite');
    await press({ key: 'Tab', code: 'Tab' });
    expect(store.preferences.shortcuts['walkman.favorite']).toBe('Tab');
  });

  it('removes a shortcut ("none"), resets one action and restores every default', async () => {
    await openShortcuts();
    const store = usePracticePreferencesStore();
    row('word.toggleExample').querySelector<HTMLButtonElement>('.shortcut-row__clear')?.click();
    await nextTick();
    expect(store.preferences.shortcuts['word.toggleExample']).toBe('');
    expect(comboButton('word.toggleExample')?.textContent?.trim()).toBe('None');
    expect(row('word.toggleExample').querySelector('.shortcut-row__clear')).toBeNull();
    row('word.toggleExample').querySelector<HTMLButtonElement>('.shortcut-row__reset')?.click();
    await nextTick();
    expect(store.preferences.shortcuts['word.toggleExample']).toBeUndefined();
    expect(comboButton('word.toggleExample')?.textContent?.trim()).toBe('Ctrl + I');
    store.setShortcut('sentence.replay', 'F4');
    store.setShortcut('playback.next', 'F6');
    await nextTick();
    document.body.querySelector<HTMLButtonElement>('.settings-shortcuts__reset-all')?.click();
    await nextTick();
    expect(store.preferences.shortcuts).toEqual({});
  });

  it('will not reset an action whose default is now taken by another action', async () => {
    await openShortcuts();
    const store = usePracticePreferencesStore();
    store.setShortcut('walkman.previous', 'P');
    store.setShortcut('walkman.next', 'ArrowUp');
    await nextTick();
    row('walkman.previous').querySelector<HTMLButtonElement>('.shortcut-row__reset')?.click();
    await nextTick();
    expect(rowMessage('walkman.previous')).toBe('↑ is already used by “Next word”.');
    expect(store.preferences.shortcuts['walkman.previous']).toBe('P');
  });

  it('warns when a word action is bound to a key that types text', async () => {
    await openShortcuts();
    await startCapture('word.replay');
    await press({ key: 'r', code: 'KeyR' });
    expect(comboButton('word.replay')?.textContent?.trim()).toBe('R');
    expect(
      row('word.replay').querySelector('.shortcut-row__message--warning')?.textContent?.trim(),
    ).toBe('This key types text, so it only works outside the answer box.');
    await startCapture('walkman.pause');
    await press({ key: 'p', code: 'KeyP' });
    expect(rowMessage('walkman.pause')).toBe('');
  });

  it('clicking the capturing combo again cancels the capture', async () => {
    await openShortcuts();
    await startCapture('sentence.pause');
    await startCapture('sentence.pause');
    expect(comboButton('sentence.pause')?.textContent?.trim()).toBe('Alt');
    const event = await press({ key: 'x', code: 'KeyX' });
    expect(event.defaultPrevented).toBe(false);
  });

  it('names keys in the interface language', async () => {
    await openShortcuts('de-DE');
    expect(comboButton('word.markKnown')?.textContent?.trim()).toBe('Strg + →');
    expect(document.body.querySelector('.settings-shortcuts__scope h3')?.textContent?.trim()).toBe(
      'Wörter üben',
    );
  });
});
