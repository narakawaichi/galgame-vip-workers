/**
 * 客户端通用 fetch 封装，统一错误处理 + JSON 解析
 */
export interface ApiOk<T> {
  ok: true;
  data: T;
}
export interface ApiErr {
  ok: false;
  error: { code: string; message: string; details?: unknown };
}
export type ApiResp<T> = ApiOk<T> | ApiErr;

export class ApiError extends Error {
  code: string;
  details: unknown;
  status: number;
  /** 服务端原始 message（"参数校验失败"等通用文案），未拼字段细节 */
  rawMessage: string;
  constructor(code: string, message: string, status: number, details?: unknown) {
    // 关键：构造时把 zod flatten 的 fieldErrors / formErrors 拼到 message 上，
    // 这样上层 `toast.error(e.message)` 直接拿到具体字段错误，无需改动调用点。
    const detailed = humanizeValidationDetails(message, details);
    super(detailed);
    this.code = code;
    this.status = status;
    this.details = details;
    this.rawMessage = message;
  }
}

/**
 * 把 zod ZodError.flatten() 的结果（`{ formErrors: string[], fieldErrors: Record<string, string[]> }`）
 * 拼接成对用户友好的 message：
 *
 *   - fieldErrors 优先（含具体字段名）：`密码必须包含字母与数字；用户名仅支持字母、数字、下划线、连字符`
 *   - 其次 formErrors（整体性校验错误）
 *   - 都为空才回退到原始 fallback message
 *
 *   多条之间用全角分号「；」拼接，保持中文阅读节奏。
 *   如果 details 不是 zod flatten 结构，原样返回 fallback。
 */
function humanizeValidationDetails(fallback: string, details: unknown): string {
  if (!details || typeof details !== 'object') return fallback;
  const d = details as { formErrors?: unknown; fieldErrors?: unknown };

  const fieldMsgs: string[] = [];
  if (d.fieldErrors && typeof d.fieldErrors === 'object') {
    for (const arr of Object.values(d.fieldErrors as Record<string, unknown>)) {
      if (Array.isArray(arr)) {
        for (const m of arr) {
          if (typeof m === 'string' && m.trim()) fieldMsgs.push(m.trim());
        }
      }
    }
  }

  const formMsgs: string[] = [];
  if (Array.isArray(d.formErrors)) {
    for (const m of d.formErrors) {
      if (typeof m === 'string' && m.trim()) formMsgs.push(m.trim());
    }
  }

  const all = [...fieldMsgs, ...formMsgs];
  if (all.length === 0) return fallback;
  // 去重保持顺序
  const uniq = Array.from(new Set(all));
  return uniq.join('；');
}

interface RequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: Record<string, string>;
}

export async function api<T>(url: string, opts: RequestOptions = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'shiori',
    ...(opts.headers || {}),
  };
  let body: BodyInit | undefined;
  if (opts.body !== undefined && opts.body !== null) {
    if (isFormData) {
      body = opts.body as FormData;
    } else {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      body = JSON.stringify(opts.body);
    }
  }
  const res = await fetch(url, { ...opts, headers, body, credentials: 'same-origin' });
  let json: ApiResp<T>;
  try {
    json = (await res.json()) as ApiResp<T>;
  } catch {
    throw new ApiError('NETWORK', `HTTP ${res.status}`, res.status);
  }
  if (!json.ok) {
    throw new ApiError(json.error.code, json.error.message, res.status, json.error.details);
  }
  return json.data;
}

export const apiGet = <T>(url: string) => api<T>(url, { method: 'GET' });
export const apiPost = <T>(url: string, body?: unknown) => api<T>(url, { method: 'POST', body });
export const apiPut = <T>(url: string, body?: unknown) => api<T>(url, { method: 'PUT', body });
export const apiPatch = <T>(url: string, body?: unknown) => api<T>(url, { method: 'PATCH', body });
export const apiDelete = <T>(url: string) => api<T>(url, { method: 'DELETE' });
