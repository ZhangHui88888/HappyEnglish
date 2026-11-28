import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../server/http-helpers';
import { practiceErrorResponse } from '../../server/practice/route-table';

function silenceErrorLog() {
  return vi.spyOn(console, 'error').mockImplementation(() => undefined);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('practiceErrorResponse', () => {
  it('answers an HttpError with its status, code and message', async () => {
    const log = silenceErrorLog();
    const response = practiceErrorResponse(new HttpError(404, 'chapter_not_found', '章节不存在'));
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({ error: '章节不存在', code: 'chapter_not_found' });
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'validation_failed'],
    [409, 'all_mastered'],
    [501, 'not_implemented'],
    [502, 'tts_unavailable'],
  ])('keeps status %i for code %s', async (status, code) => {
    const response = practiceErrorResponse(new HttpError(status, code, '日志消息'));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: '日志消息', code });
  });

  it('maps a PostgreSQL unique violation to 409 conflict', async () => {
    const duplicate = Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
    });
    const response = practiceErrorResponse(duplicate);
    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: string; code: string };
    expect(body.code).toBe('conflict');
    expect(body.error).not.toBe('');
  });

  it('answers anything else with 500 internal_error and logs it', async () => {
    const log = silenceErrorLog();
    const failure = new Error('connection refused');
    const response = practiceErrorResponse(failure);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'connection refused', code: 'internal_error' });
    expect(log).toHaveBeenCalledWith('[practice-api]', failure);
  });

  it.each([
    ['a foreign-key violation', Object.assign(new Error('fk'), { code: '23503' })],
    ['a thrown string', 'boom'],
    ['null', null],
    ['undefined', undefined],
    ['an object with a numeric code', { code: 23505 }],
    ['an object that only looks like an HttpError', { status: 404, code: 'book_not_found' }],
  ])('treats %s as an internal error', async (_label, thrown) => {
    const log = silenceErrorLog();
    const response = practiceErrorResponse(thrown);
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ code: 'internal_error' });
    expect(log).toHaveBeenCalledTimes(1);
  });
});
