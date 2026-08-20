import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * Access Workers bindings from an OpenNext route or server component.
 *
 * The async form works for dynamic App Router routes and throws during a static
 * build without a Worker context. Callers that can render a fallback should
 * catch that error instead of manufacturing a Node-only database connection.
 */
export async function getWorkerContext() {
  return getCloudflareContext({ async: true });
}

export async function getD1Database(): Promise<D1Database> {
  return (await getWorkerContext()).env.DB;
}

export async function getMediaBucket(): Promise<R2Bucket> {
  return (await getWorkerContext()).env.MEDIA_BUCKET;
}

export async function getAppCache(): Promise<KVNamespace> {
  return (await getWorkerContext()).env.APP_CACHE;
}

export function toBoolean(value: unknown): boolean {
  return value === 1 || value === true || value === '1';
}

export function utcNow(): string {
  return new Date().toISOString();
}

export function utcAfterSeconds(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

export function parseSqliteDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function scalarNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
