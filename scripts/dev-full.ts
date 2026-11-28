const api = Bun.spawn(['bun', '--watch', 'server/library-server.ts'], {
  stdout: 'inherit',
  stderr: 'inherit',
});
const frontend = Bun.spawn(['bun', 'run', 'dev:ui'], {
  stdout: 'inherit',
  stderr: 'inherit',
});

const stop = () => {
  api.kill();
  frontend.kill();
};

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

const result = await Promise.race([api.exited, frontend.exited]);
stop();
process.exit(result);
