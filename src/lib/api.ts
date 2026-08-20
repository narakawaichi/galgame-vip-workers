import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

/**
 * 统一 API 响应封装
 */
export interface ApiOk<T> {
  ok: true;
  data: T;
}
export interface ApiErr {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json<ApiOk<T>>({ ok: true, data }, init);
}

export function err(code: string, message: string, status = 400, details?: unknown): NextResponse {
  return NextResponse.json<ApiErr>({ ok: false, error: { code, message, details } }, { status });
}

/**
 * Next.js 用于控制流的内部 sentinel 错误（动态路由探测、redirect、notFound 等）。
 * 必须原样抛回去让 Next 自己处理，否则会被误当作业务错误。
 */
function isNextInternalError(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false;
  const digest = (e as { digest?: unknown }).digest;
  if (typeof digest === 'string') {
    if (digest === 'DYNAMIC_SERVER_USAGE') return true;
    if (digest === 'NEXT_NOT_FOUND') return true;
    if (digest.startsWith('NEXT_REDIRECT')) return true;
  }
  return false;
}

/**
 * 把异常转成响应（适合在 catch 中调用）
 */
export function errorResponse(e: unknown): NextResponse {
  // Next 内部控制流错误：直接抛回去，不当成业务错误
  if (isNextInternalError(e)) {
    throw e;
  }
  if (e instanceof ZodError) {
    return err('VALIDATION', '参数校验失败', 400, e.flatten());
  }
  if (typeof e === 'object' && e !== null && 'code' in e && 'message' in e) {
    const code = String((e as { code: unknown }).code);
    const message = String((e as { message: unknown }).message);
    return err(code, message, 400);
  }
  console.error('[api] unexpected error', e);
  return err('INTERNAL', '服务内部错误', 500);
}
