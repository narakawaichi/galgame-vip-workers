import { NextRequest } from 'next/server';
import { getR2MediaConfig, normalizeObjectKey, readR2Object } from '@/lib/r2-media';

export const dynamic = 'force-dynamic';
function objectHeaders(object: R2ObjectBody, cacheControl: string): Headers {
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', object.httpMetadata?.cacheControl || cacheControl);
  headers.set('accept-ranges', 'bytes');
  return headers;
}

function parseRange(value: string | null, size: number): R2Range | null | 'invalid' {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim());
  if (!match) return 'invalid';
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return 'invalid';
  if (!rawStart) {
    const suffix = Number(rawEnd);
    return Number.isInteger(suffix) && suffix > 0 ? { suffix: Math.min(suffix, size) } : 'invalid';
  }
  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : size - 1;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    start >= size
  ) {
    return 'invalid';
  }
  return { offset: start, length: Math.min(end, size - 1) - start + 1 };
}

function isSuffixRange(range: R2Range): range is { suffix: number } {
  return 'suffix' in range;
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  const rawKey = (await ctx.params).key?.join('/') || '';
  const key = normalizeObjectKey(rawKey);
  if (!key) return new Response('Bad Request', { status: 400 });

  const config = await getR2MediaConfig();
  const initial = await readR2Object(key);
  if (!initial) return new Response('Not Found', { status: 404 });
  if (request.headers.get('if-none-match') === initial.httpEtag) {
    return new Response(null, {
      status: 304,
      headers: objectHeaders(initial, config.defaultCacheControl),
    });
  }
  const range = parseRange(request.headers.get('range'), initial.size);
  if (range === 'invalid') {
    return new Response('Range Not Satisfiable', {
      status: 416,
      headers: { 'content-range': `bytes */${initial.size}` },
    });
  }
  const object = range ? await readR2Object(key, { range }) : initial;
  if (!object) return new Response('Not Found', { status: 404 });

  const headers = objectHeaders(object, config.defaultCacheControl);
  if (range) {
    let offset: number;
    let length: number;
    if (isSuffixRange(range)) {
      offset = initial.size - range.suffix;
      length = range.suffix;
    } else {
      offset = typeof range.offset === 'number' ? range.offset : 0;
      length = typeof range.length === 'number' ? range.length : initial.size - offset;
    }
    headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${initial.size}`);
    headers.set('content-length', String(length));
  } else {
    headers.set('content-length', String(object.size));
  }
  if (request.method === 'HEAD') return new Response(null, { headers });
  return new Response(object.body, { status: range ? 206 : 200, headers });
}

export async function HEAD(request: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  return GET(request, ctx);
}
