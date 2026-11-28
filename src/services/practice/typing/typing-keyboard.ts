/**
 * US QWERTY layout of the on-screen keyboard, and which key (plus which Shift) types a
 * character. Touch-typing convention: Shift is pressed with the hand that does not type the
 * key, so a left-hand key gets the right Shift and the other way round.
 */

type KeyboardHand = 'left' | 'right';

export interface KeyboardKey {
  /** `KeyboardEvent.code` of the key ('KeyA', 'Digit1', 'Space', 'ShiftLeft'). */
  id: string;
  /** Printed on the key: the letter, the unshifted symbol, or a symbol for a control key. */
  label: string;
  /** Second symbol printed above `label` on symbol keys. */
  shiftLabel?: string;
  /** Width in key units (a letter key is 1; every row adds up to 15). */
  width: number;
  hand: KeyboardHand;
  /** F and J carry the home-row bumps. */
  home?: boolean;
}

interface KeyHint {
  keyId: string;
  /** The Shift to hold, or `null` when none is needed. */
  shiftId: string | null;
}

interface CharacterKey {
  key: KeyboardKey;
  base: string;
  shifted: string;
}

/** Character keys wider than one unit. */
const WIDE_KEYS: Readonly<Record<string, number>> = { Backslash: 1.5 };

const control = (id: string, label: string, width: number, hand: KeyboardHand): KeyboardKey => ({
  id,
  label,
  width,
  hand,
});

/** Symbol keys from `base + shifted` pairs such as '1!' or ';:'. */
function symbolKeys(pairs: string, ids: readonly string[], hand: KeyboardHand): CharacterKey[] {
  return ids.map((id, index) => {
    const base = pairs.charAt(index * 2);
    const shifted = pairs.charAt(index * 2 + 1);
    const key = { id, label: base, shiftLabel: shifted, width: WIDE_KEYS[id] ?? 1, hand };
    return { key, base, shifted };
  });
}

function letterKeys(letters: string, hand: KeyboardHand): CharacterKey[] {
  return [...letters].map((letter) => {
    const upper = letter.toUpperCase();
    const home = letter === 'f' || letter === 'j';
    const key: KeyboardKey = { id: `Key${upper}`, label: upper, width: 1, hand, home };
    return { key, base: letter, shifted: upper };
  });
}

const digitIds = (digits: string): string[] => [...digits].map((digit) => `Digit${digit}`);

const NUMBER_ROW: readonly CharacterKey[] = [
  ...symbolKeys('`~', ['Backquote'], 'left'),
  ...symbolKeys('1!2@3#4$5%', digitIds('12345'), 'left'),
  ...symbolKeys('6^7&8*9(0)', digitIds('67890'), 'right'),
  ...symbolKeys('-_=+', ['Minus', 'Equal'], 'right'),
];
const TOP_ROW: readonly CharacterKey[] = [
  ...letterKeys('qwert', 'left'),
  ...letterKeys('yuiop', 'right'),
  ...symbolKeys('[{]}\\|', ['BracketLeft', 'BracketRight', 'Backslash'], 'right'),
];
const HOME_ROW: readonly CharacterKey[] = [
  ...letterKeys('asdfg', 'left'),
  ...letterKeys('hjkl', 'right'),
  ...symbolKeys(';:\'"', ['Semicolon', 'Quote'], 'right'),
];
const BOTTOM_ROW: readonly CharacterKey[] = [
  ...letterKeys('zxcvb', 'left'),
  ...letterKeys('nm', 'right'),
  ...symbolKeys(',<.>/?', ['Comma', 'Period', 'Slash'], 'right'),
];

const SPACE_KEY = control('Space', '', 6, 'right');
const keysOf = (row: readonly CharacterKey[]): KeyboardKey[] => row.map((entry) => entry.key);

/** Rows of the keyboard, control keys included, in drawing order. */
export const US_KEYBOARD_ROWS: ReadonlyArray<readonly KeyboardKey[]> = [
  [...keysOf(NUMBER_ROW), control('Backspace', '⌫', 2, 'right')],
  [control('Tab', '⇥', 1.5, 'left'), ...keysOf(TOP_ROW)],
  [
    control('CapsLock', '⇪', 1.75, 'left'),
    ...keysOf(HOME_ROW),
    control('Enter', '↵', 2.25, 'right'),
  ],
  [
    control('ShiftLeft', '⇧', 2.25, 'left'),
    ...keysOf(BOTTOM_ROW),
    control('ShiftRight', '⇧', 2.75, 'right'),
  ],
  [SPACE_KEY],
];

const SHIFT_FOR_HAND: Record<KeyboardHand, string> = { left: 'ShiftRight', right: 'ShiftLeft' };

const HINTS: ReadonlyMap<string, KeyHint> = new Map([
  [' ', { keyId: SPACE_KEY.id, shiftId: null }],
  ...[NUMBER_ROW, TOP_ROW, HOME_ROW, BOTTOM_ROW].flat().flatMap(
    ({ key, base, shifted }): Array<[string, KeyHint]> => [
      [base, { keyId: key.id, shiftId: null }],
      [shifted, { keyId: key.id, shiftId: SHIFT_FOR_HAND[key.hand] }],
    ],
  ),
]);

/** The key (and Shift) that types `character`; `null` for anything a US keyboard cannot type. */
export function keyHintFor(character: string | undefined): KeyHint | null {
  return character === undefined ? null : (HINTS.get(character) ?? null);
}
