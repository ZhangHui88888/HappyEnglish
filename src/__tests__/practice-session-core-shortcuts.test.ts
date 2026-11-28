import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { effectScope, ref, type EffectScope, type Ref } from 'vue';
import { usePracticeShortcuts } from 'src/composables/practice/sessions/usePracticeShortcuts';
import {
  findShortcut,
  isActivatableControl,
  isTextField,
  isTypingCombo,
} from 'src/services/practice/sessions/shortcut-matching';
import type { ShortcutScope } from 'src/services/practice/shared/shortcut-registry';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';

let scope: EffectScope | undefined;
const cleanup: Array<() => void> = [];

afterEach(() => {
  scope?.stop();
  scope = undefined;
  cleanup.splice(0).forEach((run) => run());
});

type Handlers = Record<string, Mock<() => void>>;

function listen(
  scopeName: ShortcutScope,
  actionIds: string[],
  options: { enabled?: Ref<boolean>; answerInput?: Ref<HTMLElement | null> } = {},
): Handlers {
  const handlers: Handlers = Object.fromEntries(actionIds.map((id) => [id, vi.fn<() => void>()]));
  scope = effectScope(true);
  scope.run(() => usePracticeShortcuts(scopeName, handlers, options));
  return handlers;
}

/** An element attached to the body (removed after the test). */
function attach<T extends HTMLElement>(element: T, parent: HTMLElement = document.body): T {
  parent.append(element);
  cleanup.push(() => element.remove());
  return element;
}

function press(target: EventTarget, init: KeyboardEventInit, type = 'keydown'): KeyboardEvent {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

describe('usePracticeShortcuts: matching', () => {
  it('runs the handler of the default combo and prevents the default action', () => {
    const handlers = listen('word', ['word.replay', 'word.toggleList']);
    const tab = press(document.body, { key: 'Tab', code: 'Tab' });
    expect(handlers['word.replay']).toHaveBeenCalledOnce();
    expect(tab.defaultPrevented).toBe(true);
    press(document.body, { key: 'l', code: 'KeyL', ctrlKey: true });
    expect(handlers['word.toggleList']).toHaveBeenCalledOnce();
  });

  it('uses the overrides of the preferences store, read at each key', () => {
    const handlers = listen('word', ['word.skip']);
    usePracticePreferencesStore().setShortcut('word.skip', 'Ctrl+J');
    press(document.body, { key: 'ArrowDown', code: 'ArrowDown' });
    expect(handlers['word.skip']).not.toHaveBeenCalled();
    press(document.body, { key: 'j', code: 'KeyJ', ctrlKey: true });
    expect(handlers['word.skip']).toHaveBeenCalledOnce();
  });

  it('matches digits by key position, whatever the layout or the keypad', () => {
    const handlers = listen('word', ['word.choice1', 'word.dontKnow']);
    press(document.body, { key: '&', code: 'Digit1' });
    press(document.body, { key: '5', code: 'Numpad5' });
    expect(handlers['word.choice1']).toHaveBeenCalledOnce();
    expect(handlers['word.dontKnow']).toHaveBeenCalledOnce();
  });

  it('leaves keys without a handler and actions of other scopes to the page', () => {
    const handlers = listen('walkman', ['walkman.next']);
    const tab = press(document.body, { key: 'Tab' });
    const up = press(document.body, { key: 'ArrowUp' });
    expect(tab.defaultPrevented).toBe(false);
    expect(up.defaultPrevented).toBe(false);
    press(document.body, { key: 'ArrowDown' });
    expect(handlers['walkman.next']).toHaveBeenCalledOnce();
  });

  it.each([
    ['an IME composition', { key: 'a', isComposing: true }],
    ['the IME process key', { key: 'Process' }],
    ['an auto-repeat', { key: 'ArrowDown', repeat: true }],
  ])('ignores %s', (_name, init) => {
    const handlers = listen('word', ['word.skip', 'word.reveal']);
    usePracticePreferencesStore().setShortcut('word.reveal', 'A');
    press(document.body, init);
    expect(handlers['word.skip']).not.toHaveBeenCalled();
    expect(handlers['word.reveal']).not.toHaveBeenCalled();
  });

  it('ignores keys another handler already took', () => {
    // Listeners of the same target and phase run in the order they were added.
    const taker = (event: Event) => event.preventDefault();
    window.addEventListener('keydown', taker, true);
    cleanup.push(() => window.removeEventListener('keydown', taker, true));
    const handlers = listen('word', ['word.skip']);
    press(document.body, { key: 'ArrowDown' });
    expect(handlers['word.skip']).not.toHaveBeenCalled();
  });

  it.each(['dialog', 'alertdialog', 'listbox', 'menu'])('ignores keys inside [role=%s]', (role) => {
    const handlers = listen('word', ['word.skip']);
    const container = attach(document.createElement('div'));
    container.setAttribute('role', role);
    const button = attach(document.createElement('button'), container);
    press(button, { key: 'ArrowDown' });
    expect(handlers['word.skip']).not.toHaveBeenCalled();
  });

  it('can be switched off and on', () => {
    const enabled = ref(false);
    const handlers = listen('word', ['word.skip'], { enabled });
    press(document.body, { key: 'ArrowDown' });
    enabled.value = true;
    press(document.body, { key: 'ArrowDown' });
    expect(handlers['word.skip']).toHaveBeenCalledOnce();
  });

  it('stops listening when its scope ends', () => {
    const handlers = listen('word', ['word.skip']);
    scope?.stop();
    const event = press(document.body, { key: 'ArrowDown' });
    expect(handlers['word.skip']).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('usePracticeShortcuts: text fields', () => {
  function answerSetup() {
    const input = attach(document.createElement('input'));
    const handlers = listen(
      'word',
      [
        'word.submit',
        'word.replay',
        'word.previous',
        'word.markKnown',
        'word.choice1',
        'word.reveal',
        'word.playExample',
      ],
      { answerInput: ref<HTMLElement | null>(input) },
    );
    return { input, handlers };
  }

  it('lets Enter, Tab, arrows and modifier combos work in the answer input', () => {
    const { input, handlers } = answerSetup();
    press(input, { key: 'Enter' });
    press(input, { key: 'Tab' });
    press(input, { key: 'ArrowUp' });
    press(input, { key: 'ArrowRight', ctrlKey: true });
    press(input, { key: 'Alt' });
    press(input, { key: 'Alt' }, 'keyup');
    for (const id of [
      'word.submit',
      'word.replay',
      'word.previous',
      'word.markKnown',
      'word.playExample',
    ]) {
      expect(handlers[id], id).toHaveBeenCalledOnce();
    }
  });

  it('never takes typing keys in the answer input', () => {
    const { input, handlers } = answerSetup();
    usePracticePreferencesStore().setShortcut('word.reveal', 'S');
    const digit = press(input, { key: '1', code: 'Digit1' });
    const letter = press(input, { key: 's', code: 'KeyS' });
    expect(handlers['word.choice1']).not.toHaveBeenCalled();
    expect(handlers['word.reveal']).not.toHaveBeenCalled();
    expect(digit.defaultPrevented).toBe(false);
    expect(letter.defaultPrevented).toBe(false);
    press(document.body, { key: 's', code: 'KeyS' });
    expect(handlers['word.reveal']).toHaveBeenCalledOnce();
  });

  it('fires nothing in other text fields, editable content included', () => {
    const handlers = listen('word', ['word.submit', 'word.toggleList', 'word.skip']);
    const search = attach(document.createElement('textarea'));
    const editable = attach(document.createElement('div'));
    editable.setAttribute('contenteditable', 'true');
    const inner = attach(document.createElement('span'), editable);
    for (const target of [search, inner]) {
      press(target, { key: 'Enter' });
      press(target, { key: 'l', ctrlKey: true });
      press(target, { key: 'ArrowDown' });
    }
    expect(Object.values(handlers).every((handler) => handler.mock.calls.length === 0)).toBe(true);
  });

  it('takes Tab only from the answer input or the body, and never Shift+Tab', () => {
    const { handlers } = answerSetup();
    const button = attach(document.createElement('button'));
    const fromButton = press(button, { key: 'Tab' });
    expect(fromButton.defaultPrevented).toBe(false);
    usePracticePreferencesStore().setShortcut('word.replay', 'Shift+Tab');
    const shiftTab = press(document.body, { key: 'Tab', shiftKey: true });
    expect(shiftTab.defaultPrevented).toBe(false);
    expect(handlers['word.replay']).not.toHaveBeenCalled();
  });

  it('takes digits on buttons (choice steps have no text input)', () => {
    const { handlers } = answerSetup();
    const option = attach(document.createElement('button'));
    press(option, { key: '1', code: 'Digit1' });
    expect(handlers['word.choice1']).toHaveBeenCalledOnce();
  });

  it('leaves Enter and Space on a focused button or link to it (R-words-10)', () => {
    const { handlers } = answerSetup();
    usePracticePreferencesStore().setShortcut('word.replay', 'Space');
    const button = attach(document.createElement('button'));
    const link = attach(document.createElement('a'));
    link.href = '#somewhere';
    const roleButton = attach(document.createElement('div'));
    roleButton.setAttribute('role', 'button');
    for (const target of [button, link, roleButton]) {
      const enter = press(target, { key: 'Enter', code: 'Enter' });
      const space = press(target, { key: ' ', code: 'Space' });
      expect(enter.defaultPrevented).toBe(false);
      expect(space.defaultPrevented).toBe(false);
    }
    expect(handlers['word.submit']).not.toHaveBeenCalled();
    expect(handlers['word.replay']).not.toHaveBeenCalled();
    // The body and the answer input keep their Enter.
    press(document.body, { key: 'Enter', code: 'Enter' });
    expect(handlers['word.submit']).toHaveBeenCalledOnce();
  });
});

describe('usePracticeShortcuts: bare Alt', () => {
  it('fires on keyup and prevents the default of both events', () => {
    const handlers = listen('walkman', ['walkman.pause']);
    const down = press(document.body, { key: 'Alt', altKey: true });
    expect(handlers['walkman.pause']).not.toHaveBeenCalled();
    const repeat = press(document.body, { key: 'Alt', altKey: true, repeat: true });
    const up = press(document.body, { key: 'Alt' }, 'keyup');
    expect(handlers['walkman.pause']).toHaveBeenCalledOnce();
    expect(down.defaultPrevented).toBe(true);
    expect(up.defaultPrevented).toBe(true);
    expect(repeat.defaultPrevented).toBe(false);
  });

  it('does not fire when another key was pressed in between or the window lost focus', () => {
    const handlers = listen('word', ['word.playExample']);
    press(document.body, { key: 'Alt', altKey: true });
    press(document.body, { key: 'Tab', altKey: true });
    press(document.body, { key: 'Alt' }, 'keyup');
    press(document.body, { key: 'Alt', altKey: true });
    window.dispatchEvent(new Event('blur'));
    press(document.body, { key: 'Alt' }, 'keyup');
    expect(handlers['word.playExample']).not.toHaveBeenCalled();
  });

  it('does not fire for AltGr or Ctrl+Alt, nor while switched off', () => {
    const enabled = ref(true);
    const handlers = listen('word', ['word.playExample'], { enabled });
    press(document.body, { key: 'AltGraph', ctrlKey: true, altKey: true });
    press(document.body, { key: 'AltGraph' }, 'keyup');
    press(document.body, { key: 'Alt', ctrlKey: true, altKey: true });
    press(document.body, { key: 'Alt' }, 'keyup');
    press(document.body, { key: 'Alt', altKey: true });
    enabled.value = false;
    const up = press(document.body, { key: 'Alt' }, 'keyup');
    expect(handlers['word.playExample']).not.toHaveBeenCalled();
    expect(up.defaultPrevented).toBe(true);
  });
});

describe('shortcut matching rules', () => {
  const body = { inAnswerInput: false, inOtherTextField: false, onBody: true };
  const answer = { inAnswerInput: true, inOtherTextField: false, onBody: false };
  const any = () => true;

  it('recognises typing combos', () => {
    for (const combo of [
      'A',
      'Shift+A',
      'Digit3',
      'Space',
      'Shift+Space',
      'Plus',
      '/',
      'Backspace',
      'ArrowLeft',
    ]) {
      expect(isTypingCombo(combo), combo).toBe(true);
    }
    for (const combo of [
      'Enter',
      'Tab',
      'ArrowUp',
      'Ctrl+A',
      'Alt',
      'Escape',
      'F2',
      'Ctrl+ArrowLeft',
    ]) {
      expect(isTypingCombo(combo), combo).toBe(false);
    }
  });

  it('recognises text fields', () => {
    const field = (tag: string, type?: string) => {
      const element = document.createElement(tag);
      if (type) element.setAttribute('type', type);
      return element;
    };
    expect(isTextField(field('input'))).toBe(true);
    expect(isTextField(field('input', 'search'))).toBe(true);
    expect(isTextField(field('textarea'))).toBe(true);
    expect(isTextField(field('select'))).toBe(true);
    expect(isTextField(field('input', 'checkbox'))).toBe(false);
    expect(isTextField(field('button'))).toBe(false);
    expect(isTextField(null)).toBe(false);
    expect(isTextField(window)).toBe(false);
  });

  it('finds the action of a scope bound to a combo', () => {
    expect(findShortcut('word', 'ArrowDown', {}, body, any)?.id).toBe('word.skip');
    expect(findShortcut('walkman', 'ArrowDown', {}, body, any)?.id).toBe('walkman.next');
    expect(findShortcut('word', 'ArrowDown', { 'word.skip': '' }, body, any)).toBeUndefined();
    expect(findShortcut('word', 'ArrowDown', {}, body, () => false)).toBeUndefined();
    expect(findShortcut('word', 'Digit2', {}, answer, any)).toBeUndefined();
    expect(findShortcut('word', 'Enter', {}, answer, any)?.id).toBe('word.submit');
    expect(
      findShortcut('word', 'Enter', {}, { ...body, onBody: false, inOtherTextField: true }, any),
    ).toBeUndefined();
    const control = { ...body, onBody: false, onControl: true };
    expect(findShortcut('word', 'Enter', {}, control, any)).toBeUndefined();
    expect(findShortcut('marking', 'Enter', {}, control, any)).toBeUndefined();
    expect(findShortcut('word', 'ArrowDown', {}, control, any)?.id).toBe('word.skip');
  });

  it('recognises controls that Enter activates', () => {
    const element = (html: string): Element => {
      const host = document.createElement('div');
      host.innerHTML = html;
      return host.firstElementChild ?? host;
    };
    expect(isActivatableControl(element('<button>Go</button>'))).toBe(true);
    expect(isActivatableControl(element('<a href="#x">Go</a>'))).toBe(true);
    expect(isActivatableControl(element('<input type="checkbox">'))).toBe(true);
    expect(isActivatableControl(element('<div role="tab">A</div>'))).toBe(true);
    expect(isActivatableControl(element('<a>no link</a>'))).toBe(false);
    expect(isActivatableControl(element('<input type="text">'))).toBe(false);
    expect(isActivatableControl(document.body)).toBe(false);
    expect(isActivatableControl(window)).toBe(false);
  });
});
