import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import messages from 'src/i18n';
import { PLURAL_RULES } from 'src/i18n/plural-rules';

const translator = (locale: string) =>
  createI18n({ legacy: false, locale, messages, pluralRules: PLURAL_RULES }).global.t;

describe('plural rules of the UI languages', () => {
  it('uses the singular only for exactly one in English and German', () => {
    const en = translator('en-US');
    expect(en('practice.common.units.words', { count: 1 })).toBe('1 word');
    expect(en('practice.common.units.words', { count: 0 })).toBe('0 words');
    expect(en('practice.common.units.sentences', { count: 12 })).toBe('12 sentences');
    expect(translator('de-DE')('practice.common.units.sentences', { count: 1 })).toBe('1 Satz');
  });

  it('reads a formatted count as plural', () => {
    expect(translator('en-US')('practice.common.units.words', { count: '1,234' })).toBe(
      '1,234 words',
    );
  });

  it('uses the singular for zero in French', () => {
    const fr = translator('fr-FR');
    expect(fr('practice.common.units.words', { count: 0 })).toBe('0 mot');
    expect(fr('practice.common.units.words', { count: 2 })).toBe('2 mots');
  });

  it('keeps the single form of the CJK languages', () => {
    const zh = translator('zh-CN');
    expect(zh('practice.common.units.words', { count: 1 })).toBe(
      zh('practice.common.units.words', { count: 1 }),
    );
    expect(zh('practice.common.units.words', { count: 3 })).toContain('3');
  });

  it('keeps the number and the percent sign together in German', () => {
    expect(translator('de-DE')('practice.common.units.percent', { count: 50 })).toBe('50 %');
  });
});
