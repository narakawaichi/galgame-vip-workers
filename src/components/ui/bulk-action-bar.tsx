'use client';

/**
 * 列表批量操作工具栏。配合 `useBulkSelection` 使用。
 *
 *   const sel = useBulkSelection(ids);
 *
 *   <BulkActionBar
 *     count={sel.count}
 *     onClear={sel.clear}
 *     onSelectAll={sel.selectAll}
 *     allVisible={ids.length}
 *     primaryAction={{ label: '删除所选', onClick: doBulkDelete, tone: 'danger', busy: deleting }}
 *   />
 *
 * 设计点：
 *   - count === 0 时不渲染，避免占位
 *   - 视觉与 `confirm-dialog` 一致：圆角胶囊 + tone 配色
 *   - 主操作（通常是「批量删除」）右对齐；其它次要操作可由 children 传入
 */
import { Loader2, Trash2, X, CheckSquare } from 'lucide-react';
import { forwardRef, useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface BulkPrimaryAction {
  label: string;
  onClick: () => void;
  tone?: 'danger' | 'primary' | 'default';
  busy?: boolean;
  /** 自定义图标；默认 danger → Trash2，其它 → undefined */
  icon?: ReactNode;
}

export interface BulkActionBarProps {
  /** 当前已选条数（一般来自 sel.count） */
  count: number;
  /** 清空选择 */
  onClear: () => void;
  /** 选中当前可见全部；不传则不渲染"全选"按钮 */
  onSelectAll?: () => void;
  /** 当前可见条目总数；用于显示「已选 N / 共 M」 */
  allVisible?: number;
  /** 主操作（一般是批量删除） */
  primaryAction: BulkPrimaryAction;
  /** 额外的次要操作槽 */
  children?: ReactNode;
  /** 自定义 className（外层包裹层） */
  className?: string;
}

export function BulkActionBar({
  count,
  onClear,
  onSelectAll,
  allVisible,
  primaryAction,
  children,
  className,
}: BulkActionBarProps) {
  if (count <= 0) return null;

  const tone = primaryAction.tone ?? 'danger';
  const toneCls =
    tone === 'danger'
      ? 'border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15'
      : tone === 'primary'
        ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
        : 'border-border/50 bg-foreground/5 text-foreground hover:bg-foreground/10';
  const defaultIcon = tone === 'danger' ? <Trash2 className="h-3.5 w-3.5" /> : null;

  return (
    <div
      className={cn(
        'sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-primary/30 bg-primary/[0.06] px-3 py-2 text-xs shadow-card-soft backdrop-blur',
        className,
      )}
      role="region"
      aria-label="批量操作"
    >
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
        <CheckSquare className="h-3.5 w-3.5 text-primary" />
        已选 <span className="tabular-nums text-primary">{count}</span>
        {typeof allVisible === 'number' && (
          <span className="text-foreground/55"> / 当前页 {allVisible}</span>
        )}
      </span>

      {onSelectAll && (
        <button
          type="button"
          onClick={onSelectAll}
          className="rounded-md border border-border/40 bg-card px-2 py-1 text-foreground/70 hover:bg-foreground/5"
        >
          全选当前页
        </button>
      )}
      <button
        type="button"
        onClick={onClear}
        className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-card px-2 py-1 text-foreground/65 hover:bg-foreground/5"
      >
        <X className="h-3 w-3" /> 取消选择
      </button>

      {children}

      <div className="ml-auto">
        <button
          type="button"
          onClick={primaryAction.onClick}
          disabled={!!primaryAction.busy}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition disabled:opacity-60',
            toneCls,
          )}
        >
          {primaryAction.busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            (primaryAction.icon ?? defaultIcon)
          )}
          {primaryAction.label}
        </button>
      </div>
    </div>
  );
}

/**
 * 单行 / 单卡片用的复选框，统一尺寸与样式。
 * 大多数场景直接 `<input type="checkbox">` 就够；这里抽出来是为了 indeterminate 支持。
 */
export interface RowCheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  indeterminate?: boolean;
}

export const RowCheckbox = forwardRef<HTMLInputElement, RowCheckboxProps>(function RowCheckbox(
  { indeterminate, className, ...rest },
  externalRef,
) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    const node = innerRef.current;
    if (!node) return;
    node.indeterminate = !!indeterminate && !rest.checked;
  }, [indeterminate, rest.checked]);

  return (
    <input
      ref={(node) => {
        innerRef.current = node;
        if (typeof externalRef === 'function') externalRef(node);
        else if (externalRef)
          (externalRef as React.MutableRefObject<HTMLInputElement | null>).current = node;
      }}
      type="checkbox"
      className={cn(
        'h-3.5 w-3.5 cursor-pointer rounded border-border/60 text-primary focus:ring-1 focus:ring-primary/40',
        className,
      )}
      onClick={(e) => e.stopPropagation()}
      {...rest}
    />
  );
});
