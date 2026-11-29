// @vitest-environment node
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseAiProxyPath } from '../shared/ai-proxy-path';
import { forwardAiProxyRequest } from '../../server/ai-proxy';
import { isBuildStale } from '../../server/build-freshness';
import { serveStaticFile } from '../../server/static-site';
import { createWebHandler } from '../../server/web-handler';

let root: string;
let distDir: string;

async function write(relativePath: string, content: string, mtime?: Date): Promise<string> {
  const file = path.join(root, relativePath);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
  if (mtime) await utimes(file, mtime, mtime);
  return file;
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'happyenglish-web-'));
  distDir = path.join(root, 'dist', 'spa');
  await write('dist/spa/index.html', '<!doctype html><div id="q-app"></div>');
  await write('dist/spa/assets/index-abc123.js', 'console.log(1)');
  await write('dist/spa/icons/favicon.png', 'png');
  await write('secret.txt', 'outside dist');
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

function get(pathname: string, init?: RequestInit): Request {
  return new Request(`http://localhost:9000${pathname}`, init);
}

describe('serveStaticFile', () => {
  it('serves a hashed asset with a long-lived cache header', async () => {
    const response = await serveStaticFile(distDir, get('/assets/index-abc123.js'));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('console.log(1)');
    expect(response.headers.get('content-type')).toContain('javascript');
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('serves index.html uncached for the root and for client-side routes', async () => {
    for (const pathname of ['/', '/books', '/practice/books', '/books/abc/chapter/1']) {
      const response = await serveStaticFile(distDir, get(pathname));
      expect(response.status).toBe(200);
      expect(await response.text()).toContain('q-app');
      expect(response.headers.get('content-type')).toContain('text/html');
      expect(response.headers.get('cache-control')).toBe('no-cache');
    }
  });

  it('answers 404 for a missing file that looks like an asset instead of the app shell', async () => {
    for (const pathname of ['/assets/missing-000.js', '/icons/none.png']) {
      const response = await serveStaticFile(distDir, get(pathname));
      expect(response.status).toBe(404);
    }
  });

  it('never serves files outside the build directory', async () => {
    for (const pathname of [
      '/../../secret.txt',
      '/..%2f..%2fsecret.txt',
      '/%2e%2e/%2e%2e/secret.txt',
    ]) {
      const response = await serveStaticFile(distDir, get(pathname));
      expect(await response.text()).not.toContain('outside dist');
    }
  });

  it('rejects methods other than GET and HEAD', async () => {
    const response = await serveStaticFile(distDir, get('/', { method: 'POST' }));
    expect(response.status).toBe(405);
  });

  it('answers HEAD without a body', async () => {
    const response = await serveStaticFile(
      distDir,
      get('/assets/index-abc123.js', { method: 'HEAD' }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });
});

describe('parseAiProxyPath', () => {
  it('splits the upstream host from the rest of the path', () => {
    expect(parseAiProxyPath('/api/ai/api.example.com/v1/chat/completions?stream=1')).toEqual({
      hostname: 'api.example.com',
      path: '/v1/chat/completions?stream=1',
    });
  });

  it('adds /v1 in front of OpenAI-style endpoints that lack it', () => {
    expect(parseAiProxyPath('/api/ai/api.example.com/chat/completions')?.path).toBe(
      '/v1/chat/completions',
    );
    expect(parseAiProxyPath('/api/ai/api.example.com/custom/path')?.path).toBe('/custom/path');
    expect(parseAiProxyPath('/api/ai/api.example.com')?.path).toBe('/');
  });

  it('rejects paths without a dotted hostname', () => {
    expect(parseAiProxyPath('/api/ai/localhost/v1/models')).toBeUndefined();
    expect(parseAiProxyPath('/api/ai/')).toBeUndefined();
    expect(parseAiProxyPath('/api/books')).toBeUndefined();
  });
});

describe('forwardAiProxyRequest', () => {
  it('forwards method, body and credentials to the upstream host over https', async () => {
    const upstream = vi.fn((_url: string, _init: RequestInit) =>
      Promise.resolve(
        new Response('data: hello\n\n', {
          status: 200,
          headers: {
            'content-type': 'text/event-stream',
            'content-encoding': 'gzip',
            'content-length': '999',
          },
        }),
      ),
    );
    const request = get('/api/ai/api.example.com/chat/completions', {
      method: 'POST',
      headers: {
        authorization: 'Bearer test-key',
        'content-type': 'application/json',
        'x-forwarded-for': '10.0.0.1',
      },
      body: '{"stream":true}',
    });

    const response = await forwardAiProxyRequest(request, upstream as unknown as typeof fetch);

    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('authorization')).toBe('Bearer test-key');
    expect(headers.get('x-forwarded-for')).toBeNull();
    expect(headers.get('host')).toBeNull();
    expect(await new Response(init.body).text()).toBe('{"stream":true}');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('data: hello\n\n');
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    // The runtime already decoded the body, so the encoding headers must not be passed on.
    expect(response.headers.get('content-encoding')).toBeNull();
    expect(response.headers.get('content-length')).toBeNull();
  });

  it('answers 404 for a malformed proxy path without calling upstream', async () => {
    const upstream = vi.fn();
    const response = await forwardAiProxyRequest(
      get('/api/ai/not-a-host/v1/models'),
      upstream as unknown as typeof fetch,
    );
    expect(response.status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('answers 502 when the upstream request fails', async () => {
    const upstream = vi.fn(() => Promise.reject(new Error('connect ECONNREFUSED')));
    const response = await forwardAiProxyRequest(
      get('/api/ai/api.example.com/v1/models'),
      upstream as unknown as typeof fetch,
    );
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('ECONNREFUSED');
  });
});

describe('createWebHandler', () => {
  const handleApi = vi.fn(() => Promise.resolve(Response.json({ ok: true })));
  const forwardAi = vi.fn(() => Promise.resolve(new Response('ai')));
  const handler = () => createWebHandler({ distDir, handleApi, forwardAi });

  it('routes /api/ai/* to the AI proxy, other /api/* to the API and the rest to the build', async () => {
    expect(await (await handler()(get('/api/ai/api.example.com/v1/models'))).text()).toBe('ai');
    expect(await (await handler()(get('/api/books'))).json()).toEqual({ ok: true });
    expect(await (await handler()(get('/api/health'))).json()).toEqual({ ok: true });
    expect(await (await handler()(get('/practice'))).text()).toContain('q-app');
  });

  it('does not treat a page whose path merely starts with "api" as an API call', async () => {
    handleApi.mockClear();
    const response = await handler()(get('/apiary'));
    expect(await response.text()).toContain('q-app');
    expect(handleApi).not.toHaveBeenCalled();
  });
});

describe('isBuildStale', () => {
  const old = new Date('2026-01-01T00:00:00Z');
  const recent = new Date('2026-06-01T00:00:00Z');

  it('is stale when the build output is missing', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'happyenglish-stale-'));
    await mkdir(path.join(dir, 'src'), { recursive: true });
    await writeFile(path.join(dir, 'src', 'a.ts'), '');
    expect(
      await isBuildStale({
        output: path.join(dir, 'dist/spa/index.html'),
        inputs: [path.join(dir, 'src')],
      }),
    ).toBe(true);
    await rm(dir, { recursive: true, force: true });
  });

  it('is stale when any input file is newer than the build output, at any depth', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'happyenglish-stale-'));
    const output = path.join(dir, 'dist/spa/index.html');
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, '');
    await utimes(output, recent, recent);
    const deep = path.join(dir, 'src/pages/deep/Page.vue');
    await mkdir(path.dirname(deep), { recursive: true });
    await writeFile(deep, '');
    await utimes(deep, old, old);
    const single = path.join(dir, 'package.json');
    await writeFile(single, '{}');
    await utimes(single, old, old);
    const inputs = [path.join(dir, 'src'), single, path.join(dir, 'missing-input')];

    expect(await isBuildStale({ output, inputs })).toBe(false);

    const newer = new Date('2026-07-01T00:00:00Z');
    await utimes(deep, newer, newer);
    expect(await isBuildStale({ output, inputs })).toBe(true);

    await utimes(deep, old, old);
    await utimes(single, newer, newer);
    expect(await isBuildStale({ output, inputs })).toBe(true);
    await rm(dir, { recursive: true, force: true });
  });

  it('ignores test files, which never end up in the build', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'happyenglish-stale-'));
    const output = path.join(dir, 'dist/spa/index.html');
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, '');
    await utimes(output, recent, recent);
    const newer = new Date('2026-07-01T00:00:00Z');
    for (const file of ['src/__tests__/a.test.ts', 'src/services/b.test.ts']) {
      const full = path.join(dir, file);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, '');
      await utimes(full, newer, newer);
    }
    expect(await isBuildStale({ output, inputs: [path.join(dir, 'src')] })).toBe(false);
    await rm(dir, { recursive: true, force: true });
  });
});
