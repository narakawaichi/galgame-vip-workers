import { getWorkerContext } from './runtime';

/**
 * Write a small, privacy-preserving event to Analytics Engine.
 * The dataset is provisioned lazily by Cloudflare on the first datapoint.
 * Analytics failures never affect the request that is being measured.
 */
export async function recordAnalyticsEvent(input: {
  event: string;
  request?: Request;
  value?: number;
  path?: string;
}) {
  try {
    const { env } = await getWorkerContext();
    // ANALYTICS binding 已从 wrangler.jsonc 移除（账号未启用 Analytics Engine）；
    // 显式声明为可选类型，运行时为 undefined 时直接跳过。
    const dataset = (env as unknown as { ANALYTICS?: AnalyticsEngineDataset }).ANALYTICS;
    if (!dataset) return;
    const path = input.path ?? (input.request ? new URL(input.request.url).pathname : undefined);
    dataset.writeDataPoint({
      indexes: [input.event.slice(0, 64)],
      blobs: [path?.slice(0, 256) ?? null],
      doubles: [input.value ?? 1],
    });
  } catch {
    // Telemetry must never make a page or health check fail.
  }
}
