import type { ChatMessage } from 'src/services/ai/types/ai-service';

/**
 * Pieces shared by the practice-suite prompts (AI story, AI example sentences). The prompts are
 * English; the model answers with JSON only, which the services parse and validate.
 */

const PRACTICE_SYSTEM_PROMPT = [
  'You write English learning material for native speakers of Chinese.',
  'Your English is natural and idiomatic at CEFR level B1–B2: everyday vocabulary, clear grammar, no slang.',
  'Your translations are faithful, fluent Simplified Chinese.',
  'You always answer with JSON only.',
].join(' ');

const JSON_ONLY_RULE = 'Reply with the JSON only: no explanations, no Markdown, no code fences.';

/** How a target word may appear; the services recognise exactly these forms. */
export const PRACTICE_WORD_FORM_RULE =
  'Keep every target word exactly as given, or add only a regular ending (-s, -es, -ed, -ing); never replace it with a synonym, an irregular form or another word of the same family.';

export interface PracticePromptParts {
  /** First line: what to write. */
  task: string;
  /** Numbered automatically. */
  rules: readonly string[];
  /** What the answer is, e.g. "one JSON object". */
  answer: string;
  /** Example of the expected JSON. */
  shape: string;
  /** Sent as JSON after the rules. */
  targets: unknown;
}

/** System message plus one user message: task, numbered rules, JSON shape, target words. */
export function buildPracticeMessages(parts: PracticePromptParts): ChatMessage[] {
  const user = [
    parts.task,
    '',
    'Rules:',
    ...parts.rules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    `Answer with ${parts.answer} in exactly this shape:`,
    parts.shape,
    JSON_ONLY_RULE,
    '',
    `Target words: ${JSON.stringify(parts.targets)}`,
  ].join('\n');
  return [
    { role: 'system', content: PRACTICE_SYSTEM_PROMPT },
    { role: 'user', content: user },
  ];
}

/** Sent after a reply that could not be parsed or validated; `reason` says what was wrong. */
export function buildPracticeJsonRetryPrompt(reason: string): string {
  return `Your previous reply could not be used: ${reason}. Send the complete reply again, corrected and following every rule. ${JSON_ONLY_RULE}`;
}

/** Sent once when a valid reply still lacks something; `problem` names it. */
export function buildPracticeFollowUpPrompt(problem: string, fix: string): string {
  return `${problem} ${fix} Keep all the other rules and the same JSON shape. ${JSON_ONLY_RULE}`;
}
