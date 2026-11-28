import { describe, expect, it } from 'vitest';
import { formatCount, formatDate } from 'src/i18n/formatters';

describe('界面日期和数量格式', () => {
  it('缺失与无效日期显示占位符，时间戳 0 仍为有效日期', () => {
    expect(formatDate(undefined, 'en-US')).toBe('—');
    expect(formatDate('invalid', 'en-US')).toBe('—');
    expect(formatDate(0, 'en-US')).not.toBe('—');
  });
  it('按语言改变日期顺序和数量单位', () => {
    const date = new Date(2026, 8, 16, 12);
    expect(formatDate(date, 'de-DE')).toBe('16.9.2026');
    expect(formatDate(date, 'en-US')).toBe('9/16/2026');
    expect(formatCount(12000, 'en-US')).toBe('12K');
    expect(formatCount(12000, 'zh-CN')).toBe('1.2万');
  });
});
