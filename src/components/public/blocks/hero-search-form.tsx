'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';

/**
 * Hero 嵌入式搜索框（client component）
 *
 * 用 GET form 直接提交到 /search?q=xxx — 即便 JS 没加载也能正常工作。
 * 客户端状态仅用于 UX 增强（聚焦时阴影、回车提交、清空按钮）。
 */
export function HeroSearchForm({
  placeholder,
  defaultValue,
  themeColor,
}: {
  placeholder: string;
  defaultValue?: string;
  themeColor: string;
}) {
  const [v, setV] = useState(defaultValue ?? '');
  return (
    <form
      noValidate
      action="/search"
      method="GET"
      className="group relative mx-auto flex w-full max-w-xl items-center gap-2 rounded-full border border-white/30 bg-white/15 px-5 py-3 text-sm text-white shadow-card-float backdrop-blur-md transition focus-within:bg-white/25"
    >
      <Search className="h-4 w-4 shrink-0 text-white/80" />
      <input
        name="q"
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder={placeholder}
        // - border-0：去掉 user-agent 默认那条 1px input 边框（透明 bg 上会显出方框）
        // - appearance-none：去掉浏览器对 input 的原生外观（特别是 Safari / iOS 的圆角内框）
        // - placeholder-shown:caret-transparent：未输入时不显光标，避免 placeholder 旁那条短竖线
        className="flex-1 border-0 bg-transparent text-white placeholder:text-white/65 placeholder-shown:caret-transparent appearance-none focus:outline-none focus:ring-0"
        aria-label="搜索"
        autoComplete="off"
      />
      <button
        type="submit"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition hover:scale-105"
        style={{ backgroundColor: themeColor }}
        aria-label="提交搜索"
      >
        <Search className="h-4 w-4 text-white" />
      </button>
    </form>
  );
}
