/**
 * 智能菜单图标组件：SVG 代码 → Lucide 名 → fallback 的优先级降级。
 *
 * 用途：菜单管理（MenuItem.icon）允许 admin 自由填写：
 *   1. 完整 SVG 代码（推荐，最灵活；自定义品牌图 / 简笔画都行）
 *   2. Lucide 图标名（向后兼容老数据，如 "home"、"heart"）
 *   3. 留空 → 走 fallback（调用方传入，比如 mobile-drawer 按 URL 推断）
 *
 * 安全：
 *   菜单只能在后台 admin (panel) 编辑，作者本身已是受信任角色。
 *   尽管如此，仍对 SVG 字符串做基本 sanitize：
 *     - 删除 <script>...</script>
 *     - 删除 on* 事件属性（onclick, onload, onerror …）
 *     - 删除 javascript: 协议的 href/src
 *   这降低了：1) admin 不慎复制了带恶意脚本的 SVG；2) 假如未来扩展到非 admin 编辑场景的事故面。
 *
 * 尺寸：
 *   外层 <span> 由 className 控制实际宽高（h-5 w-5 等），
 *   注入的 <svg> 被改写为 width="100%" height="100%"，自适应父容器。
 *   颜色：SVG 自身写 `fill="currentColor"` / `stroke="currentColor"` 时会跟随 text-* 颜色。
 */
import { Sparkles, type LucideIcon } from 'lucide-react';
import { resolveLucideIcon } from '@/lib/lucide-icon-map';
import { cn } from '@/lib/utils';

interface Props {
  icon: string | null | undefined;
  className?: string;
  /** icon 为空 / 解析失败时的兜底组件，默认 Sparkles */
  fallback?: LucideIcon;
}

/** trim 后以 <svg 开头视为 SVG */
function looksLikeSvg(raw: string): boolean {
  return raw.trimStart().toLowerCase().startsWith('<svg');
}

/**
 * 对 SVG 字符串做基本清理 + 尺寸归一。
 *
 * 返回可以直接喂 dangerouslySetInnerHTML 的字符串。
 */
function prepareSvg(raw: string): string {
  let s = raw;
  // 1) 删 <script> 段
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
  // 2) 删 on* 事件属性（双引号、单引号、无引号）
  s = s.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*[^\s"'>]+/gi, '');
  // 3) javascript: 协议
  s = s.replace(/(href|xlink:href|src)\s*=\s*"\s*javascript:[^"]*"/gi, '');
  s = s.replace(/(href|xlink:href|src)\s*=\s*'\s*javascript:[^']*'/gi, '');
  // 4) 根 <svg> 标签：删 width/height 属性，注入 100% 让外层 className 决定尺寸
  s = s.replace(/^(\s*<svg)([^>]*)(>)/i, (_match, open, attrs: string, close) => {
    const cleaned = attrs
      .replace(/\swidth\s*=\s*"[^"]*"/gi, '')
      .replace(/\sheight\s*=\s*"[^"]*"/gi, '')
      .replace(/\swidth\s*=\s*'[^']*'/gi, '')
      .replace(/\sheight\s*=\s*'[^']*'/gi, '');
    return `${open}${cleaned} width="100%" height="100%" aria-hidden="true"${close}`;
  });
  return s;
}

export function MenuIcon({ icon, className, fallback }: Props) {
  // 1. SVG 代码
  if (icon && looksLikeSvg(icon)) {
    return (
      <span
        className={cn('inline-flex shrink-0 items-center justify-center', className)}
        // admin only 编辑 + 已 sanitize，可接受
        dangerouslySetInnerHTML={{ __html: prepareSvg(icon) }}
        aria-hidden
      />
    );
  }
  // 2. Lucide 名 / 兜底
  const LucideCmp = icon ? resolveLucideIcon(icon, fallback ?? Sparkles) : fallback ?? Sparkles;
  return <LucideCmp className={className} aria-hidden />;
}
