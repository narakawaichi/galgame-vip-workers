'use client';

import { useState } from 'react';
import { Magnet, Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { recordDownloadClick } from '@/lib/download-tracking';

/**
 * 磁力 / ed2k 链接专用按钮
 *
 * 与普通 http(s) 下载按钮的差异：
 *   - 磁力链浏览器没有标准下载行为（取决于用户是否装 BT 客户端，且系统设置）
 *   - 直接 a[href=magnet:] 在某些浏览器会弹「未知协议」对话框
 *   - 因此默认行为改为：复制到剪贴板 + 同时尝试触发系统 BT 客户端
 *
 * 实现：
 *   1. 主点击：先 navigator.clipboard.writeText(url)，提示「已复制」
 *   2. 同时通过隐藏 a.click() 触发协议跳转（装了 BT 的用户能直接打开）
 *   3. onClick 触发 recordDownloadClick 上报点击数
 */
export function MagnetButton({
 url,
 linkId,
 size,
 className,
}: {
  url: string;
  linkId: string;
  size?: string | null;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const isEd2k = url.toLowerCase().startsWith('ed2k:');

  async function handleClick() {
    recordDownloadClick(linkId);
    // 1) 复制到剪贴板
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(isEd2k ? 'eMule 链接已复制' : '磁力链已复制', {
        description: '装有 BT 客户端的用户可直接粘贴',
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('复制失败，请长按选中复制');
    }
    // 2) 同时触发协议跳转（装了 BT 客户端的用户会自动打开）
    try {
      const a = document.createElement('a');
      a.href = url;
      a.rel = 'noopener nofollow';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // 部分浏览器禁止脚本触发未知协议；已经复制成功，忽略即可
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'tappable inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium shadow-sm transition active:scale-[0.98]',
        copied
          ? 'bg-matcha-500 text-white'
          : 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white hover:brightness-110',
        className,
      )}
      title="复制磁力链 + 尝试唤起 BT 客户端"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Magnet className="h-3.5 w-3.5" />}
      <span>
        {copied ? '已复制' : isEd2k ? '复制 eMule' : '复制磁力'}
      </span>
      {size && (
        <span className="ml-0.5 text-[10px] opacity-75">· {size}</span>
      )}
      {!copied && <Copy className="h-3 w-3 opacity-70" />}
    </button>
  );
}

/** 简单判断是否为磁力 / ed2k 链接（前台展示分支用） */
export function isMagneticLink(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.startsWith('magnet:') || lower.startsWith('ed2k:');
}
