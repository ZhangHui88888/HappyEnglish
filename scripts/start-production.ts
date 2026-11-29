/**
 * `bun run start`：日常使用入口。前端产物不存在或比源码旧时先构建，再启动生产服务。
 * 开发仍用 `bun run dev`（两者都占用 9000 与 8791，不能同时运行）。
 */
import path from 'node:path';
import { isBuildStale } from '../server/build-freshness';

const root = path.resolve(import.meta.dir, '..');
const inRoot = (relativePath: string) => path.join(root, relativePath);

const stale = await isBuildStale({
  output: inRoot('dist/spa/index.html'),
  inputs: [
    'src',
    'public',
    'index.html',
    'quasar.config.ts',
    'vite-plugins',
    'package.json',
    'bun.lock',
    'tsconfig.json',
    'postcss.config.js',
    'tailwind.config.cjs',
  ].map(inRoot),
});

if (stale) {
  console.info('前端产物不存在或已过期，正在构建（通常需要一两分钟）...');
  const build = Bun.spawn(['bun', 'run', 'build:spa'], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  const exitCode = await build.exited;
  if (exitCode !== 0) {
    console.error('前端构建失败，未启动服务。请根据上方输出修复后重试。');
    process.exit(exitCode);
  }
}

await import('../server/production-server');
