#!/usr/bin/env node
/**
 * 生产启动包装脚本
 *
 * 解决的问题：
 *   `next start` 在监听端口之前不会加载 `.env`，所以 `.env` 里的 `PORT`
 *   对 `next start` 无效（它默认听 3000，无视 .env 中的 PORT）。
 *
 * 本脚本流程：
 *   1. 读取最终 PORT（默认 3000）
 *   2. spawn `next start -p <PORT>`，stdio 透传
 *
 * 使用：
 *   - `pnpm start`        → next start，端口走 .env
 *   - 服务端覆盖端口：直接环境变量优先，例：`PORT=4000 pnpm start`
 */

const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');

const port = String(process.env.PORT || 3000);

const nextBin = require.resolve('next/dist/bin/next');

const child = spawn(process.execPath, [nextBin, 'start', '-p', port], {
  cwd: ROOT,
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});

// 优雅退出：把信号转发给子进程
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => child.kill(sig));
}
