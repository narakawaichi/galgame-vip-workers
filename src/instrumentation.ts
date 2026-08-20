/**
 * Next.js 全局 instrumentation 入口（Next 15+ 自动调用一次）
 *
 * Workers 部署不依赖 Node 进程级副作用，因此保留一个无操作入口。
 */
export async function register(): Promise<void> {}
