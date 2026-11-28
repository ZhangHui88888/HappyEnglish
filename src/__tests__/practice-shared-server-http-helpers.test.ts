import { describe, expect, it } from 'vitest';
import { HttpError, json, noContent, pageParams, readJsonObject } from '../../server/http-helpers';

const VALIDATION_FAILED = { status: 400, code: 'validation_failed' };

function postRequest(body: string): Request {
  return new Request('http://localhost/api/practice/books', { method: 'POST', body });
}

function pageParamsOf(queryString: string): unknown {
  const url = new URL(`http://localhost/api/practice/words/errors${queryString}`);
  try {
    return pageParams(url);
  } catch (error) {
    return error;
  }
}

describe('HttpError', () => {
  it('carries status, code and the log message', () => {
    const error = new HttpError(404, 'book_not_found', '词书不存在');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('HttpError');
    expect(error.status).toBe(404);
    expect(error.code).toBe('book_not_found');
    expect(error.message).toBe('词书不存在');
  });
});

describe('json / noContent', () => {
  it('json answers 200 with a JSON body by default', async () => {
    const response = json({ books: [] });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({ books: [] });
  });

  it('json keeps the given status', async () => {
    const response = json({ error: '词书不存在', code: 'book_not_found' }, 404);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: '词书不存在', code: 'book_not_found' });
  });

  it('noContent answers 204 without a body', async () => {
    const response = noContent();
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
  });
});

describe('readJsonObject', () => {
  it('returns the parsed object', async () => {
    await expect(
      readJsonObject(postRequest('{"title":"我的词书","wordsPerChapter":30}')),
    ).resolves.toEqual({ title: '我的词书', wordsPerChapter: 30 });
  });

  it.each([
    ['an array', '[1,2]'],
    ['null', 'null'],
    ['a string', '"text"'],
    ['a number', '42'],
    ['broken JSON', '{"title":'],
    ['an empty body', ''],
  ])('rejects %s with validation_failed', async (_label, body) => {
    const error: unknown = await readJsonObject(postRequest(body)).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject(VALIDATION_FAILED);
  });
});

describe('pageParams', () => {
  it('defaults to the first page of 50', () => {
    expect(pageParamsOf('')).toEqual({ page: 1, pageSize: 50, offset: 0 });
    expect(pageParamsOf('?q=ab')).toEqual({ page: 1, pageSize: 50, offset: 0 });
  });

  it('computes the offset from page and pageSize', () => {
    expect(pageParamsOf('?page=3&pageSize=200&q=ab')).toEqual({
      page: 3,
      pageSize: 200,
      offset: 400,
    });
    expect(pageParamsOf('?page=2')).toEqual({ page: 2, pageSize: 50, offset: 50 });
    expect(pageParamsOf('?pageSize=1')).toEqual({ page: 1, pageSize: 1, offset: 0 });
  });

  it('treats an empty value like a missing one', () => {
    expect(pageParamsOf('?page=&pageSize=')).toEqual({ page: 1, pageSize: 50, offset: 0 });
  });

  it.each([
    ['?page=0'],
    ['?page=-1'],
    ['?page=abc'],
    ['?page=1.5'],
    ['?pageSize=0'],
    ['?pageSize=201'],
    ['?pageSize=many'],
  ])('rejects %s', (queryString) => {
    const error = pageParamsOf(queryString);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject(VALIDATION_FAILED);
  });
});
