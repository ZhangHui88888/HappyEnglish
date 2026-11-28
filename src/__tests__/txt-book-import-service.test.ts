import './setup';
import { describe, expect, it } from 'bun:test';
import {
  deriveBookTitleFromFileName,
  parseTxtBookContent,
} from '../services/txt-book-import-service';

describe('deriveBookTitleFromFileName', () => {
  it('去掉 txt 扩展名并保留原文件名作为书名', () => {
    expect(deriveBookTitleFromFileName('我在末世有套房.txt')).toBe('我在末世有套房');
    expect(deriveBookTitleFromFileName('  长篇小说.TXT  ')).toBe('长篇小说');
  });

  it('空文件名回退为未命名书籍', () => {
    expect(deriveBookTitleFromFileName(' .txt ')).toBe('未命名书籍');
  });
});

describe('parseTxtBookContent', () => {
  it('按中文章节标题拆分章节并生成段落', () => {
    const result = parseTxtBookContent(
      '测试小说.txt',
      ['第一章 初见', '', '这是第一段。', '这是第二段。', '', '第二章 重逢', '新的正文。'].join(
        '\n',
      ),
    );

    expect(result.title).toBe('测试小说');
    expect(result.chapterCount).toBe(2);
    expect(result.paragraphCount).toBe(3);
    expect(result.volumes).toHaveLength(1);
    expect(result.volumes[0]?.title).toBe('全书');
    expect(result.volumes[0]?.chapters?.map((chapter) => chapter.title)).toEqual([
      '第一章 初见',
      '第二章 重逢',
    ]);
    expect(result.volumes[0]?.chapters?.[0]?.content?.map((paragraph) => paragraph.text)).toEqual([
      '这是第一段。',
      '这是第二段。',
    ]);
  });

  it('保留首个章节标题之前的正文为前言', () => {
    const result = parseTxtBookContent(
      '有前言.txt',
      ['这是开场说明。', '', '第一章 正文', '章节内容。'].join('\n'),
    );

    expect(result.volumes[0]?.chapters?.map((chapter) => chapter.title)).toEqual([
      '前言',
      '第一章 正文',
    ]);
    expect(result.volumes[0]?.chapters?.[0]?.content?.[0]?.text).toBe('这是开场说明。');
  });

  it('没有章节标题时回退为单个正文章节', () => {
    const result = parseTxtBookContent('散文.txt', '第一段。\n\n第二段。');

    expect(result.chapterCount).toBe(1);
    expect(result.volumes[0]?.chapters?.[0]?.title).toBe('正文');
    expect(result.volumes[0]?.chapters?.[0]?.content?.map((paragraph) => paragraph.text)).toEqual([
      '第一段。',
      '第二段。',
    ]);
  });

  it('支持常见的序章与数字章节标题', () => {
    const result = parseTxtBookContent(
      '格式.txt',
      ['序章', '序章内容。', 'Chapter 1 Start', 'English heading content.', '第12回 归来', '结尾。'].join(
        '\n',
      ),
    );

    expect(result.volumes[0]?.chapters?.map((chapter) => chapter.title)).toEqual([
      '序章',
      'Chapter 1 Start',
      '第12回 归来',
    ]);
  });

  it('拒绝空白文本', () => {
    expect(() => parseTxtBookContent('空书.txt', '\ufeff\r\n  \r\n')).toThrow('TXT 文件没有可导入的正文');
  });
});
