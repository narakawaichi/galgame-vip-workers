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
    const dataset = env.ANALYTICS;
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
