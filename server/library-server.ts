import { runMigrations } from './database';
import { handleLibraryRequest, libraryApiErrorResponse } from './library-api-handler';
import { startMediaJobWorker } from './media-job-worker';

const port = Number(process.env.LIBRARY_API_PORT || 8791);
const hostname = '127.0.0.1';

await runMigrations();
await startMediaJobWorker();

Bun.serve({
  hostname,
  port,
  // 默认 10 秒：首次生成内置词书、同步合成语音等请求会被提前断开。
  idleTimeout: 60,
  async fetch(request) {
    try {
      return await handleLibraryRequest(request);
    } catch (error) {
      return libraryApiErrorResponse(error);
    }
  },
});

console.info(`HappyEnglish 书库 API 已启动：http://${hostname}:${port}`);
