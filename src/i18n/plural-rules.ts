import type { PluralizationRule } from 'vue-i18n';

/** vue-i18n's own choice for messages with three or more cases (`none | one | many`). */
const manyForms = (choice: number): number => (choice ? Math.min(Math.abs(choice), 2) : 0);

/**
 * `'{count} word | {count} words'`: the first case only for exactly one. A count passed as a
 * formatted string reaches the rule as -1 (no plural index) and reads as plural.
 */
const oneOrMany: PluralizationRule = (choice, choicesLength) =>
  choicesLength === 2 ? (choice === 1 ? 0 : 1) : manyForms(choice);

/** French also uses the singular for zero. */
const zeroOrOneOrMany: PluralizationRule = (choice, choicesLength) =>
  choicesLength === 2 ? (choice === 0 || choice === 1 ? 0 : 1) : manyForms(choice);

/** Plural rules of the UI languages that have plural forms (CJK messages have a single case). */
export const PLURAL_RULES: Record<string, PluralizationRule> = {
  'en-US': oneOrMany,
  'de-DE': oneOrMany,
  'es-ES': oneOrMany,
  'pt-BR': oneOrMany,
  'fr-FR': zeroOrOneOrMany,
};
