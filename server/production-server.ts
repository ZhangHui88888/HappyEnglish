/**
 * 日常使用的生产入口：书库 API（127.0.0.1:8791，与开发模式相同）之外，
 * 在 9000 端口托管 `dist/spa` 的前端产物，取代 Vite 开发服务器。
 * `/api` 请求在本进程内直接处理，不再经过一层代理。
 */
import path from 'node:path';
// 先执行数据库迁移、启动媒体任务与 8791 上的 API。
import './library-server';
import { handleLibraryRequest, libraryApiErrorResponse } from './library-api-handler';
import { createWebHandler } from './web-handler';

const port = Number(process.env.PORT) || 9000;
const distDir = path.resolve(import.meta.dir, '../dist/spa');

const handleRequest = createWebHandler({
  distDir,
  handleApi: async (request) => {
    try {
      return await handleLibraryRequest(request);
    } catch (error) {
      return libraryApiErrorResponse(error);
    }
  },
});

// 只监听回环地址。IPv4 与 IPv6 都监听，浏览器解析 localhost 时不必等待回退。
// AI 流式响应在思考阶段可能长时间没有数据，用 Bun 允许的最长空闲超时。
Bun.serve({ hostname: '127.0.0.1', port, idleTimeout: 255, fetch: handleRequest });
try {
  Bun.serve({ hostname: '::1', port, idleTimeout: 255, fetch: handleRequest });
} catch (error) {
  console.warn(`未能监听 [::1]:${port}（本机可能禁用了 IPv6）：`, error);
}

console.info(`HappyEnglish 已启动：http://localhost:${port}`);
