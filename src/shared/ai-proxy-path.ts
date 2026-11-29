/**
 * `/api/ai/{hostname}/...` 同源 AI 代理的路径规则，开发服务器（Vite 插件）与生产服务共用。
 */

const OPENAI_V1_ENDPOINTS = [
  '/models',
  '/chat/completions',
  '/completions',
  '/embeddings',
  '/audio',
  '/files',
  '/fine-tunes',
  '/moderations',
];

const AI_PROXY_PATH = /^\/api\/ai\/([^/?#]+)([/?].*)?$/;
const HOSTNAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/i;

export interface AiProxyTarget {
  hostname: string;
  /** 转发给上游的路径，含查询串。 */
  path: string;
}

/** OpenAI 兼容端点缺少 `/v1` 前缀时补上，其余路径保持原样。 */
export function ensureV1Prefix(path: string): string {
  if (path === '/v1' || path.startsWith('/v1/')) return path;
  return OPENAI_V1_ENDPOINTS.some((endpoint) => path.startsWith(endpoint)) ? `/v1${path}` : path;
}

/** 解析 `/api/ai/{hostname}/...`；主机名不合法时返回 undefined。 */
export function parseAiProxyPath(pathWithQuery: string): AiProxyTarget | undefined {
  const match = AI_PROXY_PATH.exec(pathWithQuery);
  const hostname = match?.[1]?.trim();
  if (!hostname || !HOSTNAME.test(hostname)) return undefined;
  const rest = match?.[2] ?? '/';
  return { hostname, path: ensureV1Prefix(rest.startsWith('/') ? rest : `/${rest}`) };
}
