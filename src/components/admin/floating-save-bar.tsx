'use client';

import { useEffect, useRef } from 'react';
import { Save } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 后台通用「浮动保存条」+ Ctrl / Cmd + S 快捷键。
 *
 * 两种用法：
 *   1. 显式回调（推荐，不依赖外层结构）：
 *        <FloatingSaveBar onSave={save} submitting={submitting} />
 *      点击 / Ctrl+S 直接调 onSave，外层是 div / section / form 都行。
 *   2. form-submit 兜底（兼容老用法）：
 *        <form noValidate onSubmit={save}><FloatingSaveBar submitting={submitting} /></form>
 *      不传 onSave 时按钮是 type="submit"，由祖先 form 的 onSubmit 接住。
 *
 * - submitting 时按钮禁用，Ctrl+S 也短路（避免重复提交）
 * - z-40 保证压在内容上但不挡 sheet/dialog（z-50）
 * - admin layout 没有 FloatingDock，右下角无冲突
 */
export function FloatingSaveBar({
  submitting,
  label = '保存',
  onSave,
}: {
  /** 提交中：按钮禁用 + 文案变化 + 图标旋转 */
  submitting?: boolean;
  /** 自定义按钮文案，默认 "保存" */
  label?: string;
  /**
   * 显式保存回调；提供时按钮变成 type="button"，点击 / Ctrl+S 直接调用此函数。
   * 不提供时回退到 type="submit" 由祖先 form 接住。
   */
  onSave?: () => void;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);

  // 全局 Ctrl/Cmd+S 监听：触发 onSave（如果有）或模拟点击让 form 接住
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const isSaveCombo =
        (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S');
      if (!isSaveCombo) return;
      // 让步：如果页面上存在 `data-shortcut="save"` 元素（一般是 modal 内的保存按钮），
      // 则不接管，由专用的 KeyboardSave 监听器处理对应的 modal 保存。
      // 这样可以避免 modal 打开时同时触发页面主保存 + modal 保存。
      if (document.querySelector('[data-shortcut="save"]:not([disabled])')) return;
      // 阻止浏览器默认「另存为页面」
      e.preventDefault();
      if (submitting) return;
      if (onSave) {
        onSave();
      } else {
        // form-submit 兜底：触发按钮 click 让浏览器原生冒泡到祖先 form
        btnRef.current?.click();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [submitting, onSave]);

  return (
    <button
      ref={btnRef}
      type={onSave ? 'button' : 'submit'}
      onClick={onSave ? () => onSave() : undefined}
      disabled={submitting}
      aria-label={`${label}（Ctrl+S）`}
      title={`${label} (Ctrl+S)`}
      className={cn(
        'fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full px-5 py-3',
        'bg-primary text-sm font-medium text-primary-foreground shadow-lg shadow-primary/30 ring-1 ring-primary/20',
        'transition hover:bg-primary/90 hover:shadow-xl hover:shadow-primary/40 active:scale-95',
        'disabled:cursor-not-allowed disabled:opacity-60',
      )}
    >
      <Save className={cn('h-4 w-4', submitting && 'animate-spin')} />
      {submitting ? '保存中…' : label}
      <kbd className="ml-1 hidden rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] tracking-wider sm:inline">
        Ctrl S
      </kbd>
    </button>
  );
}
