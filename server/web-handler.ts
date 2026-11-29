import { forwardAiProxyRequest } from './ai-proxy';
import { serveStaticFile } from './static-site';

type RequestHandler = (request: Request) => Promise<Response>;

interface WebHandlerOptions {
  /** `quasar build -m spa` 的输出目录。 */
  distDir: string;
  /** 书库与练习 API（`/api/*`）。 */
  handleApi: RequestHandler;
  forwardAi?: RequestHandler;
}

/**
 * 生产模式的站点入口，承担开发服务器的三件事：
 * `/api/ai/{hostname}` 转发到 AI 服务、其余 `/api` 交给书库 API、其他路径托管前端产物。
 */
export function createWebHandler(options: WebHandlerOptions): RequestHandler {
  const forwardAi = options.forwardAi ?? ((request) => forwardAiProxyRequest(request));
  return (request) => {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith('/api/ai/')) return forwardAi(request);
    if (pathname === '/api' || pathname.startsWith('/api/')) return options.handleApi(request);
    return serveStaticFile(options.distDir, request);
  };
}
