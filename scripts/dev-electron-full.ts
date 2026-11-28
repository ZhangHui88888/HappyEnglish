const api = Bun.spawn(['bun', '--watch', 'server/library-server.ts'], {
  stdout: 'inherit',
  stderr: 'inherit',
});
const electron = Bun.spawn(['bun', 'run', 'dev:electron:ui'], {
  stdout: 'inherit',
  stderr: 'inherit',
});

const stop = () => {
  api.kill();
  electron.kill();
};

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

const result = await Promise.race([api.exited, electron.exited]);
stop();
process.exit(result);
