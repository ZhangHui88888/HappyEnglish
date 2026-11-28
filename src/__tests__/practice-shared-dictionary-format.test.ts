import { describe, expect, it } from 'vitest';
import type { WordSense } from 'src/models/practice';
import {
  normalizePhonetic,
  parseSenses,
  shortDefinition,
  stripPosPrefixes,
} from 'src/shared/dictionary-format';

const display = (sense: WordSense): string =>
  sense.pos ? `${sense.pos} ${sense.text}` : sense.text;

describe('normalizePhonetic', () => {
  it('gives an empty string for missing input', () => {
    expect(normalizePhonetic()).toBe('');
    expect(normalizePhonetic(null)).toBe('');
    expect(normalizePhonetic('')).toBe('');
    expect(normalizePhonetic('   ')).toBe('');
  });

  it('turns the ECDICT notation into IPA between slashes', () => {
    expect(normalizePhonetic("ә'bɒliʃ")).toBe('/əˈbɒliʃ/');
    expect(normalizePhonetic("'i:ðә")).toBe('/ˈiːðə/');
    expect(normalizePhonetic('kɑ:')).toBe('/kɑː/');
    expect(normalizePhonetic("kә'miti")).toBe('/kəˈmiti/');
    expect(normalizePhonetic('ai')).toBe('/ai/');
  });

  it('keeps notation that already has slashes or brackets', () => {
    expect(normalizePhonetic('/əˈbɑɫɪʃ/')).toBe('/əˈbɑɫɪʃ/');
    expect(normalizePhonetic('/ˈaɪðɝ/')).toBe('/ˈaɪðɝ/');
    expect(normalizePhonetic("['bækkɔ:t]")).toBe('[ˈbækkɔːt]');
    expect(normalizePhonetic("/'tænis/")).toBe('/ˈtænis/');
  });
});

describe('normalizePhonetic with variants and stress dots', () => {
  it('keeps only the first of several pronunciations', () => {
    expect(normalizePhonetic('/ˈaɪðɝ/, /ˈiðɝ/')).toBe('/ˈaɪðɝ/');
    expect(normalizePhonetic('/ˈkɑnduɪt/, /ˈkɑndwɪt/, /ˈkɑndʒuɪt/')).toBe('/ˈkɑnduɪt/');
    expect(normalizePhonetic("'kɒndʌkt, -dәkt")).toBe('/ˈkɒndʌkt/');
    expect(normalizePhonetic('sju:t. su:t')).toBe('/sjuːt/');
    expect(normalizePhonetic("bɒi. 'bu:i")).toBe('/bɒi/');
    expect(normalizePhonetic("'kæsl. 'kɑ:sl")).toBe('/ˈkæsl/');
  });

  it('reads a glued dot in a notation without stress as a variant break', () => {
    expect(normalizePhonetic('bæθ.bɑ:θ')).toBe('/bæθ/');
    expect(normalizePhonetic('bәu.bau')).toBe('/bəu/');
    expect(normalizePhonetic('liv.laiv')).toBe('/liv/');
  });

  it("turns ECDICT's secondary stress dot into ˌ", () => {
    expect(normalizePhonetic(".kәuә'les")).toBe('/ˌkəuəˈles/');
    expect(normalizePhonetic("ә.sæsi'neiʃәn")).toBe('/əˌsæsiˈneiʃən/');
    expect(normalizePhonetic("'raundә.baut")).toBe('/ˈraundəˌbaut/');
    expect(normalizePhonetic("ɒ:.θɒri'tєәriәn")).toBe('/ɒːˌθɒriˈtєəriən/');
  });

  it('gives an empty string when nothing but separators is left', () => {
    expect(normalizePhonetic('.')).toBe('');
    expect(normalizePhonetic(', ;')).toBe('');
  });
});

describe('stripPosPrefixes', () => {
  it('gives an empty string when there is no definition', () => {
    expect(stripPosPrefixes('', ['n'])).toBe('');
  });

  it('removes the prefixes that are listed as parts of speech', () => {
    expect(stripPosPrefixes('n. 书, 书籍\nv. 登记, 预订\n[计] 工作簿', ['n', 'v'])).toBe(
      '书, 书籍\n登记, 预订\n[计] 工作簿',
    );
  });

  it('keeps prefixes that are not listed', () => {
    expect(stripPosPrefixes('n. 井, 泉水\ninterj. 好啦', ['n'])).toBe('井, 泉水\ninterj. 好啦');
    expect(stripPosPrefixes('n. 井', [])).toBe('n. 井');
  });

  it('compares case-insensitively and normalises line breaks', () => {
    expect(stripPosPrefixes('N. 名词\r\nvt. 放弃', ['n', 'VT'])).toBe('名词\n放弃');
  });

  it('needs a space after the prefix, like the word card always did', () => {
    expect(stripPosPrefixes('vt.播种于', ['vt'])).toBe('vt.播种于');
  });
});

describe('parseSenses', () => {
  it('parses one sense per line', () => {
    expect(parseSenses('n. 书, 书籍, 帐簿\nv. 登记, 预订\n[计] 工作簿')).toEqual([
      { pos: 'n.', text: '书, 书籍, 帐簿' },
      { pos: 'v.', text: '登记, 预订' },
      { pos: '', text: '[计] 工作簿' },
    ]);
  });

  it('skips blank lines and trims', () => {
    expect(parseSenses('  n. 苹果  \r\n\r\n   \n a. 好的 ')).toEqual([
      { pos: 'n.', text: '苹果' },
      { pos: 'a.', text: '好的' },
    ]);
    expect(parseSenses('')).toEqual([]);
  });

  it('joins several parts of speech of one line', () => {
    expect(parseSenses('vt.vi. (使)自动化')).toEqual([{ pos: 'vt./vi.', text: '(使)自动化' }]);
    expect(parseSenses('n. & adj. 示例')).toEqual([{ pos: 'n./adj.', text: '示例' }]);
    expect(parseSenses('vt.& vi. 蒸馏')).toEqual([{ pos: 'vt./vi.', text: '蒸馏' }]);
  });

  it('accepts a prefix without a following space and upper-case tags', () => {
    expect(parseSenses('vt.播种于')).toEqual([{ pos: 'vt.', text: '播种于' }]);
    expect(parseSenses('N. 名词')).toEqual([{ pos: 'n.', text: '名词' }]);
    expect(parseSenses('a. ...维的')).toEqual([{ pos: 'a.', text: '...维的' }]);
  });

  it('leaves lines without a part of speech untouched', () => {
    expect(parseSenses('do的过去式')).toEqual([{ pos: '', text: 'do的过去式' }]);
    expect(parseSenses('美国, 美利坚合众国')).toEqual([{ pos: '', text: '美国, 美利坚合众国' }]);
  });

  it('does not mistake abbreviations for parts of speech', () => {
    expect(parseSenses('e.g. 例如')).toEqual([{ pos: '', text: 'e.g. 例如' }]);
    expect(parseSenses('a.m. 上午')).toEqual([{ pos: '', text: 'a.m. 上午' }]);
    expect(parseSenses('EGA.SYS将屏幕暂存')).toEqual([{ pos: '', text: 'EGA.SYS将屏幕暂存' }]);
    expect(parseSenses('n. U.S. 公民')).toEqual([{ pos: 'n.', text: 'U.S. 公民' }]);
    expect(parseSenses('n.')).toEqual([{ pos: '', text: 'n.' }]);
  });
});

describe('shortDefinition', () => {
  it('is undefined when no sense has text', () => {
    expect(shortDefinition([])).toBeUndefined();
    expect(shortDefinition([{ pos: 'n.', text: '  ' }])).toBeUndefined();
    expect(shortDefinition([{ pos: '', text: ', ; ' }])).toBeUndefined();
  });

  it('takes the part of speech and the first two meanings of the first sense', () => {
    const senses = parseSenses('n. 书, 书籍, 帐簿, 名册\nv. 登记, 预订');
    expect(shortDefinition(senses)).toEqual({ pos: 'n.', text: '书, 书籍' });
  });

  it('skips senses without text', () => {
    expect(
      shortDefinition([
        { pos: 'n.', text: '' },
        { pos: 'v.', text: '跑, 奔跑' },
      ]),
    ).toEqual({ pos: 'v.', text: '跑, 奔跑' });
  });

  it('works without a part of speech', () => {
    expect(shortDefinition(parseSenses('do的过去式'))).toEqual({ pos: '', text: 'do的过去式' });
  });

  it('splits at ASCII and full-width separators but not inside brackets', () => {
    expect(shortDefinition(parseSenses('n. 文章；冠词；物品；条款（article的复数）'))).toEqual({
      pos: 'n.',
      text: '文章, 冠词',
    });
    expect(shortDefinition(parseSenses('n. 英寻(长度单位,合6英尺), 测深'))).toEqual({
      pos: 'n.',
      text: '英寻(长度单位,合6英尺), 测深',
    });
    expect(shortDefinition(parseSenses('[化] 意外事故; 事故'))).toEqual({
      pos: '',
      text: '[化] 意外事故, 事故',
    });
  });

  it('keeps only the first meaning when two do not fit', () => {
    const senses = parseSenses('vt. 使某人感到非常惊讶和困惑, 让人完全摸不着头脑');
    expect(shortDefinition(senses)).toEqual({ pos: 'vt.', text: '使某人感到非常惊讶和困惑' });
  });

  it('cuts a first meaning that is too long and marks the cut', () => {
    const senses = parseSenses('n. （尤指由政府或雇主给予的）特许权( concession的名词复数 ); 承认');
    const short = shortDefinition(senses);
    expect(short?.pos).toBe('n.');
    expect(short?.text.endsWith('…')).toBe(true);
    expect(display(short!)).toHaveLength(24);
    expect(display(short!)).toBe('n. （尤指由政府或雇主给予的）特许权( co…');
  });

  it('never exceeds the length limit, part of speech included', () => {
    const definitions = [
      'n. 意外事件, 机遇, 事故, 次要方面\n[化] 意外事故; 事故',
      'vt. 放弃, 抛弃, 遗弃, 使屈从, 沉溺, 放纵\nn. 放任, 无拘束, 狂热',
      'a. 合作的；有协作精神的；愿意配合的; 齐心协力的；合作进行的',
      'n. （电台或电视播放的）广告 ( commercial的名词复数 ); 以大众欣赏为目的谱写的乐曲',
      '计算机辅助教育, 计算机辅助测试, 计算机辅助翻译, 计算机辅助排版',
      'interj. 好啦',
      'vt.vi. (把...)再分, (把...)细分',
      'n. 😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀',
    ];
    for (const definition of definitions) {
      const short = shortDefinition(parseSenses(definition));
      expect(short, definition).toBeDefined();
      expect(Array.from(display(short!)).length, definition).toBeLessThanOrEqual(24);
      expect(short!.text.length, definition).toBeGreaterThan(0);
    }
  });

  it('honours a custom limit', () => {
    const senses = parseSenses('n. 意外事件, 机遇, 事故');
    expect(shortDefinition(senses, 8)).toEqual({ pos: 'n.', text: '意外事件' });
    expect(shortDefinition(senses, 6)).toEqual({ pos: 'n.', text: '意外…' });
    expect(shortDefinition(senses, 40)).toEqual({ pos: 'n.', text: '意外事件, 机遇' });
  });
});
