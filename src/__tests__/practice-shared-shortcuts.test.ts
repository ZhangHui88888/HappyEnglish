import { describe, expect, it } from 'vitest';
import {
  SHORTCUT_ACTIONS,
  actionsOfScope,
  comboFromEvent,
  effectiveCombo,
  isReservedCombo,
  shortcutLabelKey,
  type ShortcutAction,
  type ShortcutScope,
} from 'src/services/practice/shared/shortcut-registry';

const SCOPES: ShortcutScope[] = ['word', 'walkman', 'marking', 'sentence', 'playback', 'typing'];

/** SPEC 6.11: id, default combo, fixed, allowed in text inputs. */
const SPEC_TABLE: Array<[string, string, boolean, boolean]> = [
  ['word.replay', 'Tab', false, true],
  ['word.playExample', 'Alt', false, true],
  ['word.previous', 'ArrowUp', false, true],
  ['word.skip', 'ArrowDown', false, true],
  ['word.submit', 'Enter', true, true],
  ['word.markKnown', 'Ctrl+ArrowRight', false, true],
  ['word.favorite', 'Ctrl+Q', false, true],
  ['word.toggleList', 'Ctrl+L', false, true],
  ['word.toggleExample', 'Ctrl+I', false, true],
  ['word.togglePhonetic', 'Ctrl+Y', false, true],
  ['word.reveal', '', false, true],
  ['word.choice1', 'Digit1', true, false],
  ['word.choice2', 'Digit2', true, false],
  ['word.choice3', 'Digit3', true, false],
  ['word.choice4', 'Digit4', true, false],
  ['word.dontKnow', 'Digit5', true, false],
  ['walkman.previous', 'ArrowUp', false, true],
  ['walkman.next', 'ArrowDown', false, true],
  ['walkman.pause', 'Alt', false, true],
  ['walkman.favorite', 'ArrowLeft', false, true],
  ['marking.replay', 'Tab', false, true],
  ['marking.slow', 'Alt', false, true],
  ['marking.rate1', 'Digit1', true, false],
  ['marking.rate2', 'Digit2', true, false],
  ['marking.rate3', 'Digit3', true, false],
  ['marking.next', 'Enter', true, true],
  ['sentence.previous', 'ArrowUp', false, true],
  ['sentence.submitNext', 'ArrowDown', false, true],
  ['sentence.replay', 'Tab', false, true],
  ['sentence.pause', 'Alt', false, true],
  ['playback.pause', 'Alt', false, true],
  ['playback.previous', 'ArrowUp', false, true],
  ['playback.next', 'ArrowDown', false, true],
  ['typing.pause', 'Escape', true, true],
];

const actionOf = (id: string): ShortcutAction => {
  const action = SHORTCUT_ACTIONS.find((candidate) => candidate.id === id);
  if (!action) throw new Error(`unknown action ${id}`);
  return action;
};

const keyEvent = (init: KeyboardEventInit, type = 'keydown'): KeyboardEvent =>
  new KeyboardEvent(type, init);

/** A key event a browser would send for a canonical combo such as 'Ctrl+Q' or 'Digit3'. */
function eventForCombo(combo: string): KeyboardEvent {
  const parts = combo.split('+');
  const key = parts.pop() ?? '';
  const digit = /^Digit(\d)$/.exec(key)?.[1];
  const shiftKey = parts.includes('Shift');
  const typed = key.length === 1 && !shiftKey ? key.toLowerCase() : key;
  return keyEvent({
    key: digit ?? typed,
    code: digit ? `Digit${digit}` : '',
    ctrlKey: parts.includes('Ctrl') || key === 'Control',
    altKey: parts.includes('Alt') || key === 'Alt',
    shiftKey: shiftKey || key === 'Shift',
    metaKey: parts.includes('Meta') || key === 'Meta',
  });
}

describe('SHORTCUT_ACTIONS', () => {
  it('is the table of SPEC 6.11', () => {
    expect(
      SHORTCUT_ACTIONS.map((action) => [
        action.id,
        action.defaultCombo,
        action.fixed,
        action.allowInTextInput,
      ]),
    ).toEqual(SPEC_TABLE);
  });

  it('gives every action a unique id of the form <scope>.<name>', () => {
    const ids = SHORTCUT_ACTIONS.map((action) => action.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const action of SHORTCUT_ACTIONS) {
      expect(SCOPES).toContain(action.scope);
      expect(action.id).toMatch(new RegExp(`^${action.scope}\\.[a-z][A-Za-z0-9]*$`));
    }
  });

  it('has no two actions of a scope on the same default combo', () => {
    for (const scope of SCOPES) {
      const combos = actionsOfScope(scope)
        .map((action) => action.defaultCombo)
        .filter(Boolean);
      expect(new Set(combos).size, scope).toBe(combos.length);
    }
  });

  it('keeps printable default keys out of text inputs', () => {
    for (const action of SHORTCUT_ACTIONS) {
      const printable = /^(?:Digit\d|Space|Plus|.)$/.test(action.defaultCombo);
      expect(action.allowInTextInput, action.id).toBe(!printable);
    }
  });

  it('uses no reserved combo as a default and can produce every default from a key event', () => {
    for (const action of SHORTCUT_ACTIONS.filter((candidate) => candidate.defaultCombo)) {
      expect(isReservedCombo(action.defaultCombo), action.id).toBe(false);
      expect(comboFromEvent(eventForCombo(action.defaultCombo)), action.id).toBe(
        action.defaultCombo,
      );
    }
  });
});

describe('actionsOfScope', () => {
  it('returns the actions of one scope in table order', () => {
    expect(actionsOfScope('walkman').map((action) => action.id)).toEqual([
      'walkman.previous',
      'walkman.next',
      'walkman.pause',
      'walkman.favorite',
    ]);
    expect(actionsOfScope('typing').map((action) => action.id)).toEqual(['typing.pause']);
    expect(SCOPES.flatMap((scope) => actionsOfScope(scope))).toHaveLength(SHORTCUT_ACTIONS.length);
  });

  it('returns a new array each time', () => {
    const first = actionsOfScope('word');
    first.pop();
    expect(actionsOfScope('word')).toHaveLength(16);
  });
});

describe('effectiveCombo', () => {
  it('is the default combo without an override', () => {
    expect(effectiveCombo(actionOf('word.replay'), {})).toBe('Tab');
    expect(effectiveCombo(actionOf('word.reveal'), {})).toBe('');
    expect(effectiveCombo(actionOf('word.replay'), { 'word.skip': 'Ctrl+J' })).toBe('Tab');
  });

  it('is the override of a re-bindable action, including "no shortcut"', () => {
    expect(effectiveCombo(actionOf('word.replay'), { 'word.replay': 'Ctrl+R' })).toBe('Ctrl+R');
    expect(effectiveCombo(actionOf('word.replay'), { 'word.replay': '' })).toBe('');
  });

  it('ignores an override of a fixed action', () => {
    expect(effectiveCombo(actionOf('word.submit'), { 'word.submit': 'Ctrl+Enter' })).toBe('Enter');
    expect(effectiveCombo(actionOf('typing.pause'), { 'typing.pause': 'P' })).toBe('Escape');
  });
});

describe('comboFromEvent', () => {
  it.each<[string, KeyboardEventInit, string]>([
    ['a named key', { key: 'Tab', code: 'Tab' }, 'Tab'],
    ['Enter', { key: 'Enter', code: 'Enter' }, 'Enter'],
    ['Escape', { key: 'Escape', code: 'Escape' }, 'Escape'],
    ['an arrow key', { key: 'ArrowUp', code: 'ArrowUp' }, 'ArrowUp'],
    ['a letter', { key: 'q', code: 'KeyQ' }, 'Q'],
    ['Ctrl + letter', { key: 'q', code: 'KeyQ', ctrlKey: true }, 'Ctrl+Q'],
    ['Ctrl + arrow', { key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true }, 'Ctrl+ArrowRight'],
    ['Shift + Tab', { key: 'Tab', code: 'Tab', shiftKey: true }, 'Shift+Tab'],
    ['Shift + letter', { key: 'Q', code: 'KeyQ', shiftKey: true }, 'Shift+Q'],
    [
      'all modifiers in the order Ctrl, Alt, Shift, Meta',
      { key: 'T', code: 'KeyT', metaKey: true, shiftKey: true, altKey: true, ctrlKey: true },
      'Ctrl+Alt+Shift+Meta+T',
    ],
    ['a top-row digit', { key: '1', code: 'Digit1' }, 'Digit1'],
    ['a numpad digit', { key: '1', code: 'Numpad1' }, 'Digit1'],
    ['a numpad digit without NumLock', { key: 'End', code: 'Numpad1' }, 'Digit1'],
    ['a digit key on an AZERTY layout', { key: '&', code: 'Digit1' }, 'Digit1'],
    ['Shift + digit', { key: '!', code: 'Digit1', shiftKey: true }, 'Shift+Digit1'],
    ['Ctrl + digit', { key: '5', code: 'Digit5', ctrlKey: true }, 'Ctrl+Digit5'],
    ['the space bar', { key: ' ', code: 'Space' }, 'Space'],
    ['Ctrl + space', { key: ' ', code: 'Space', ctrlKey: true }, 'Ctrl+Space'],
    ['the plus key', { key: '+', code: 'Equal', shiftKey: true }, 'Shift+Plus'],
    ['punctuation', { key: '/', code: 'Slash' }, '/'],
    ['a function key', { key: 'F5', code: 'F5' }, 'F5'],
    ['a key handled by an input method', { key: 'Process', code: 'KeyA' }, 'Process'],
  ])('names %s', (_label, init, combo) => {
    expect(comboFromEvent(keyEvent(init))).toBe(combo);
  });

  it('names a modifier pressed alone by its key', () => {
    expect(comboFromEvent(keyEvent({ key: 'Alt', code: 'AltLeft', altKey: true }))).toBe('Alt');
    expect(comboFromEvent(keyEvent({ key: 'Alt', code: 'AltLeft' }, 'keyup'))).toBe('Alt');
    expect(comboFromEvent(keyEvent({ key: 'Control', code: 'ControlLeft', ctrlKey: true }))).toBe(
      'Control',
    );
    expect(comboFromEvent(keyEvent({ key: 'Shift', code: 'ShiftRight', shiftKey: true }))).toBe(
      'Shift',
    );
    expect(comboFromEvent(keyEvent({ key: 'Meta', code: 'MetaLeft', metaKey: true }))).toBe('Meta');
  });

  it('keeps the other modifiers when a modifier is pressed last', () => {
    expect(
      comboFromEvent(keyEvent({ key: 'Alt', code: 'AltLeft', altKey: true, ctrlKey: true })),
    ).toBe('Ctrl+Alt');
    expect(
      comboFromEvent(keyEvent({ key: 'Shift', code: 'ShiftLeft', shiftKey: true, altKey: true })),
    ).toBe('Alt+Shift');
    expect(
      comboFromEvent(keyEvent({ key: 'AltGraph', code: 'AltRight', ctrlKey: true, altKey: true })),
    ).toBe('Ctrl+Alt+AltGraph');
  });

  it('never returns an empty combo for an event without key information', () => {
    expect(comboFromEvent(new Event('keydown') as KeyboardEvent)).toBe('Unidentified');
    expect(comboFromEvent(keyEvent({}))).toBe('Unidentified');
  });
});

describe('isReservedCombo', () => {
  it.each([
    'Ctrl+W',
    'Ctrl+T',
    'Ctrl+N',
    'Ctrl+Shift+W',
    'Ctrl+Shift+T',
    'Ctrl+Shift+N',
    'Ctrl+Tab',
    'Ctrl+Shift+Tab',
    'Ctrl+PageUp',
    'Ctrl+PageDown',
    'Alt+F4',
    'Ctrl+E',
    'F5',
    'F11',
    'F12',
    'Shift',
    'Control',
    'Meta',
    'Ctrl+Shift',
    'Ctrl+Alt',
    'Alt+Shift',
    'Ctrl+Alt+AltGraph',
    'Process',
    'Ctrl+Process',
    'Dead',
    'Unidentified',
  ])('rejects %s', (combo) => {
    expect(isReservedCombo(combo)).toBe(true);
  });

  it.each([
    '',
    'Alt',
    'Tab',
    'Shift+Tab',
    'Enter',
    'Escape',
    'ArrowUp',
    'Ctrl+ArrowRight',
    'Ctrl+Q',
    'Ctrl+L',
    'Ctrl+R',
    'Digit1',
    'Ctrl+Digit1',
    'Space',
    'Shift+Plus',
    'A',
    'F6',
    'Alt+F5',
    'Ctrl+Shift+E',
    'PageDown',
  ])('accepts %j', (combo) => {
    expect(isReservedCombo(combo)).toBe(false);
  });
});

describe('shortcutLabelKey', () => {
  it('turns the dotted id into a camelCase message key', () => {
    expect(shortcutLabelKey('word.replay')).toBe('practice.settings.shortcuts.wordReplay');
    expect(shortcutLabelKey('word.choice1')).toBe('practice.settings.shortcuts.wordChoice1');
    expect(shortcutLabelKey('sentence.submitNext')).toBe(
      'practice.settings.shortcuts.sentenceSubmitNext',
    );
  });

  it('gives every action its own key', () => {
    const keys = SHORTCUT_ACTIONS.map((action) => shortcutLabelKey(action.id));
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^practice\.settings\.shortcuts\.[a-z][A-Za-z0-9]*$/);
    }
  });
});
