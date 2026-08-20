'use client';

import * as React from 'react';
import { Loader2, Trash2, Upload, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { MediaPickerDialog } from './media-picker-dialog';

/**
 * 后台「图片字段」通用组件：R2 媒体库选择/上传或直接填写图片 URL + 预览 + 清除。
 *
 * 使用：
 * ```tsx
 * <ImageUploadField
 *   label="Logo"
 *   value={s.logoUrl}
 *   onChange={(v) => patch('logoUrl', v)}
 *   shape="square" // 'square' (1:1) | 'wide' (16:9)
 * />
 * ```
 *
 * 上传通过 `/api/admin/media` 接口，默认 5MB 限制（图片）。
 */
export function ImageUploadField({
  label,
  hint,
  value,
  onChange,
  shape = 'square',
  placeholder = '粘贴图片 URL，或从媒体库选择 / 上传',
  maxBytes = 5 * 1024 * 1024,
  accept = 'image/*',
  previewClassName,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  shape?: 'square' | 'wide';
  placeholder?: string;
  maxBytes?: number;
  accept?: string;
  previewClassName?: string;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);

  async function pick(file: File) {
    if (!file.type.startsWith('image/')) {
      toast.error('请选择图片文件');
      return;
    }
    if (file.size > maxBytes) {
      toast.error(`图片不能超过 ${(maxBytes / 1024 / 1024).toFixed(0)} MB`);
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/admin/media', {
        method: 'POST',
        body: fd,
        credentials: 'include',
      });
      const j = (await res.json().catch(() => null)) as
        | { ok: true; data: { url: string } }
        | { ok: false; message?: string }
        | null;
      if (!res.ok || !j || !j.ok) {
        throw new Error(j && !j.ok ? (j.message ?? '上传失败') : '上传失败');
      }
      onChange(j.data.url);
      toast.success('上传完成');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '上传失败');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  const aspect = shape === 'wide' ? 'aspect-[16/9] w-full max-w-[260px]' : 'h-16 w-16';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-medium text-foreground/85">{label}</div>
        {hint && <span className="text-[11px] text-foreground/50">{hint}</span>}
      </div>

      <div className="flex flex-wrap items-start gap-3">
        {/* 预览 */}
        <div
          className={cn(
            'shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-foreground/[0.03]',
            aspect,
            previewClassName,
          )}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value}
              alt="preview"
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = '0.2';
              }}
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-[11px] text-foreground/40">
              暂无
            </div>
          )}
        </div>

        {/* 操作按钮 */}
        <div className="flex flex-1 flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) pick(f);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPickerOpen(true)}
              disabled={uploading}
            >
              <FolderOpen className="mr-1 h-3.5 w-3.5" />
              选图 / 上传
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              title="快速上传一张"
            >
              {uploading ? (
                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="mr-1 h-3.5 w-3.5" />
              )}
              {uploading ? '上传中…' : '快速上传'}
            </Button>
            {value && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                清除
              </Button>
            )}
          </div>
          <Input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            spellCheck={false}
            aria-label={`${typeof label === 'string' ? label : '图片'} URL`}
          />
        </div>
      </div>

      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        accept={accept}
        onSelect={(url) => onChange(url)}
      />
    </div>
  );
}
