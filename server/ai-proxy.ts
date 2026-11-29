import { parseAiProxyPath } from '../src/shared/ai-proxy-path';

/** 不转发给上游的请求头：连接级头部、暴露代理的头部，以及只属于本机站点的 Cookie。 */
const DROPPED_REQUEST_HEADERS = [
  'host',
  'connection',
  'content-length',
  'accept-encoding',
  'cookie',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
];

/** 运行时已经解压过响应体，这些头部再透传会让浏览器按压缩内容解析。 */
const DROPPED_RESPONSE_HEADERS = [
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
];

function plainText(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

/**
 * 生产模式下的 `/api/ai/{hostname}/...` 代理，对应开发服务器的 dynamic-ai-proxy 插件：
 * 把请求转发到 `https://{hostname}`，响应体按流原样返回（SSE 不缓冲）。
 */
export async function forwardAiProxyRequest(
  request: Request,
  fetchUpstream: typeof fetch = fetch,
): Promise<Response> {
  const url = new URL(request.url);
  const target = parseAiProxyPath(`${url.pathname}${url.search}`);
  if (!target) {
    return plainText('Invalid proxy path format. Expected: /api/ai/{hostname}/...', 404);
  }

  const headers = new Headers(request.headers);
  for (const name of DROPPED_REQUEST_HEADERS) headers.delete(name);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';

  let upstream: Response;
  try {
    upstream = await fetchUpstream(`https://${target.hostname}${target.path}`, {
      method: request.method,
      headers,
      // 请求体都是 JSON，整体读出后转发，上游能拿到明确的 Content-Length。
      ...(hasBody ? { body: await request.arrayBuffer() } : {}),
      redirect: 'manual',
      signal: request.signal,
    });
  } catch (error) {
    return plainText(`Proxy error: ${error instanceof Error ? error.message : String(error)}`, 502);
  }

  const responseHeaders = new Headers(upstream.headers);
  for (const name of DROPPED_RESPONSE_HEADERS) responseHeaders.delete(name);
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
