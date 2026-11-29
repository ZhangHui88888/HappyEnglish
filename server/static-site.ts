import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

// Vite 给 assets/ 下的文件名带内容哈希，可以长期缓存；其余文件每次重新校验，重新构建后立即生效。
const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'no-cache';

function notFound(): Response {
  return new Response('Not Found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

async function isFile(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

async function fileResponse(
  file: string,
  cacheControl: string,
  withBody: boolean,
): Promise<Response> {
  const headers = {
    'content-type': CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': cacheControl,
  };
  return new Response(withBody ? await readFile(file) : null, { headers });
}

/** 把请求路径解析成构建目录内的文件；越出目录或路径不合法时返回 undefined。 */
function resolveInside(distDir: string, pathname: string): string | undefined {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  if (decoded.includes('\0')) return undefined;
  const root = path.resolve(distDir);
  const file = path.resolve(root, `.${path.posix.normalize(`/${decoded.replaceAll('\\', '/')}`)}`);
  return file === root || file.startsWith(root + path.sep) ? file : undefined;
}

/**
 * 托管 `quasar build` 的 SPA 产物：命中文件则返回文件，
 * 没有扩展名的路径视为前端路由，回退到 index.html。
 */
export async function serveStaticFile(distDir: string, request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const withBody = request.method === 'GET';
  const pathname = new URL(request.url).pathname;
  const file = resolveInside(distDir, pathname);
  if (!file) return notFound();

  if (await isFile(file)) {
    const cacheControl = pathname.startsWith('/assets/') ? IMMUTABLE : REVALIDATE;
    return fileResponse(file, cacheControl, withBody);
  }
  // 带扩展名却不存在的是缺失的资源，返回 404 而不是把页面外壳当成脚本或图片发回去。
  if (path.extname(file) !== '') return notFound();
  return fileResponse(path.join(path.resolve(distDir), 'index.html'), REVALIDATE, withBody);
}
