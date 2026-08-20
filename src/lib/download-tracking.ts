/**
 * 浏览器侧下载点击统计。
 *
 * 实现要点：
 *   - click 用 navigator.sendBeacon 兜底（即便页面已 unload 也能送达），不阻塞跳转
 *   - 失败静默：客户端不应该因为统计接口挂掉而打扰用户
 */

/** 下载点击 +1：用户点「下载」时调用，最佳努力，不抛错。 */
export function recordDownloadClick(linkId: string): void {
  if (!linkId) return;
  if (typeof navigator === 'undefined') return;

  const url = `/api/public/downloads/${encodeURIComponent(linkId)}/click`;

  // sendBeacon 在页面跳转 / 卸载时仍能送达；优先级最高
  if (typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([JSON.stringify({})], { type: 'application/json' });
      const okSent = navigator.sendBeacon(url, blob);
      if (okSent) return;
    } catch {
      // 部分浏览器在 file:// 等协议下 sendBeacon 抛异常
    }
  }

  // 回退到 fetch keepalive（现代浏览器都支持）
  try {
    void fetch(url, {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/** 公开失效反馈。错误由调用方展示，避免下载页面被网络故障打断。 */
export async function submitDownloadReport(
  linkId: string,
  reason?: string | null,
): Promise<{ ok: true; duplicate?: boolean } | { ok: false; message: string }> {
  if (!linkId) return { ok: false, message: '链接不存在' };
  try {
    const response = await fetch(`/api/public/downloads/${encodeURIComponent(linkId)}/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: reason?.trim() || null }),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok: boolean;
      data?: { duplicate?: boolean };
      error?: { message?: string };
    } | null;
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        message: payload?.error?.message || `上报失败（${response.status}）`,
      };
    }
    return { ok: true, duplicate: payload.data?.duplicate === true };
  } catch {
    return { ok: false, message: '网络异常，请稍后重试' };
  }
}
