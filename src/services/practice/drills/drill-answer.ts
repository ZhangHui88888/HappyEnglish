/**
 * An answer as it is compared: NFKC (full-width digits and signs become ASCII), straight
 * apostrophes, lower case, single spaces; thousands separators, and the spaces or hyphens
 * between digit groups, removed; no space after a currency sign or before "%".
 */
export function normalizeDrillAnswer(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d)[ -](?=\d)/g, '$1')
    .replace(/([£$€]) /g, '$1')
    .replace(/ %/g, '%');
}

/** True when `input` matches one of the accepted written forms of an item. */
export function isDrillAnswerCorrect(input: string, accepted: readonly string[]): boolean {
  const value = normalizeDrillAnswer(input);
  return value !== '' && accepted.some((form) => normalizeDrillAnswer(form) === value);
}
