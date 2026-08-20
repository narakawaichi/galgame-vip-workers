'use client';

/**
 * 后台「设置」组共享 UI 原子组件。
 *
 * 拆分前 customize-client.tsx 是 380+ 行的大杂烩；
 * 拆成 4 个子页（常规 / 阅读与评论 / SEO / 第三方登录）后，
 * 把每页都用得上的 Card / Field / ToggleField / SaveBar / SettingsHeader 抽到这里。
 *
 * 目标：一个新设置页只关心「字段定义 + 提交参数」，UI 模板已统一。
 */

import * as React from 'react';
import { Save, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { FloatingSaveBar } from '@/components/admin/floating-save-bar';

// ────────────────────────── 顶部标题 ──────────────────────────

export function SettingsHeader({
  title,
  description,
  submitting,
  onSubmit,
}: {
  title: string;
  description?: string;
  /** 是否正在提交（按钮禁用 + 文案变化） */
  submitting?: boolean;
  /** 留空表示该页不需要保存按钮（只读页面） */
  onSubmit?: () => void;
}) {
  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          {description && <p className="mt-1 text-xs text-foreground/55">{description}</p>}
        </div>
        {onSubmit && (
          <Button
            type="button"
            disabled={submitting}
            onClick={onSubmit}
            className="self-start sm:self-auto"
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            {submitting ? '保存中…' : '保存'}
          </Button>
        )}
      </header>
      {/* 浮动保存条 + Ctrl/Cmd+S 快捷键：直接传 onSave，不依赖外层 form */}
      {onSubmit && <FloatingSaveBar submitting={submitting} onSave={onSubmit} />}
    </>
  );
}

// ────────────────────────── 卡片 ──────────────────────────

export function SettingsCard({
  title,
  Icon,
  children,
  /** 默认 grid md:cols-2；传 false 则单列 */
  twoColumns = true,
  description,
}: {
  title: string;
  Icon?: LucideIcon;
  children: React.ReactNode;
  twoColumns?: boolean;
  description?: string;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft">
      <div>
        <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold">
          {Icon && <Icon className="h-4 w-4 text-primary" />}
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-[11px] leading-relaxed text-foreground/55">{description}</p>
        )}
      </div>
      <div className={cn('grid gap-4', twoColumns && 'md:grid-cols-2')}>{children}</div>
    </section>
  );
}

// ────────────────────────── 单字段 ──────────────────────────

export function Field({
  label,
  hint,
  children,
  fullWidth,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  /** 在 twoColumns 卡片里强制占满整行 */
  fullWidth?: boolean;
}) {
  return (
    <div className={cn('space-y-1.5', fullWidth && 'md:col-span-2')}>
      <Label className="text-xs">{label}</Label>
      {children}
      {hint && <p className="text-[11px] leading-relaxed text-foreground/50">{hint}</p>}
    </div>
  );
}

// ────────────────────────── 开关字段 ──────────────────────────

export function ToggleField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <div className="flex h-9 items-center justify-between rounded-xl border border-border/40 px-3">
        <span className="text-sm">{label}</span>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
      {hint && <p className="text-[11px] leading-relaxed text-foreground/50">{hint}</p>}
    </label>
  );
}
