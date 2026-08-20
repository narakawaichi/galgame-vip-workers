'use client';

/**
 * 头像 / 背景图 上传 Modal
 *
 *  重构后的版本：复用全站统一的 <Dialog> 组件（Radix UI + zoom-in/out + fade 动画），
 *  不再自带颜色渐变额彩条、额外 backdrop 和自定义关闭按钮。使之与项目其他 Modal
 *  （确认框 / 编辑表单等）保持视觉一致。
 *
 *  流程：
 *    1. 父组件传入 open + kind('avatar' | 'banner') → 弹出 modal
 *    2. 用户点击「选择图片」打开文件选择器
 *    3. 文件读到本地 ObjectURL 显示预览
 *    4. 用户点「确认修改」→ XMLHttpRequest 上传到 /api/auth/upload
 *       - 实时显示进度条（百分比 + 进度条 width）
 *       - 上传完成 → 调 onUploaded(url) 给父组件，父组件负责持久化到 user 表
 *    5. 取消 / 关闭 → revoke ObjectURL，清理状态
 *
 *  注意：
 *    - 上传中不允许关闭（Esc/点 backdrop/Close），避免中途终止后状态错乱。
 *    - XHR onprogress 仅在请求体上传期间有意义；服务端处理时间不计入。
 */

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Check, Loader2, AlertCircle, ImageIcon, UserCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export type AvatarBannerKind = 'avatar' | 'banner';

interface Props {
  open: boolean;
  kind: AvatarBannerKind;
  /** 用户当前的头像 / 背景 URL，仅用于初始 modal 打开时展示"原图" */
  currentUrl?: string | null;
  /** 上传成功后回调，父组件负责把 url 持久化到 user 表 */
  onUploaded: (url: string) => void | Promise<void>;
  onClose: () => void;
}

const MAX_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

export function AvatarBannerModal({ open, kind, currentUrl, onUploaded, onClose }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  // 选中的本地文件（ObjectURL 预览）
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0); // 0-100
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // 关 modal 时清理本地状态 + 中止可能的上传
  useEffect(() => {
    if (open) return;
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setUploading(false);
    setProgress(0);
    setErrMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 卸载时也兜底清理 ObjectURL
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function pickFile() {
    inputRef.current?.click();
  }

  function onChangeFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setErrMsg('请选择图片文件（jpg / png / webp / gif）');
      return;
    }
    if (f.size > MAX_SIZE) {
      setErrMsg(`图片不能超过 ${(MAX_SIZE / 1024 / 1024).toFixed(0)}MB`);
      return;
    }
    setErrMsg(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  }

  function confirmUpload() {
    if (!file) return;
    setUploading(true);
    setProgress(0);
    setErrMsg(null);

    const fd = new FormData();
    fd.append('file', file);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open('POST', '/api/auth/upload', true);
    xhr.withCredentials = true;

    // 进度（仅上传阶段）
    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable) return;
      const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
      setProgress(pct);
    };

    xhr.onload = async () => {
      xhrRef.current = null;
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        // ignore
      }
      const json = parsed as
        | { ok: true; data: { url: string } }
        | { ok: false; error: { message?: string } }
        | null;

      if (xhr.status >= 200 && xhr.status < 300 && json && 'ok' in json && json.ok) {
        setProgress(100);
        try {
          await onUploaded(json.data.url);
          onClose();
        } catch (e) {
          setErrMsg(e instanceof Error ? e.message : '保存失败');
          setUploading(false);
        }
      } else {
        const msg =
          (json && 'ok' in json && !json.ok && json.error?.message) ||
          `上传失败（HTTP ${xhr.status}）`;
        setErrMsg(msg);
        setUploading(false);
      }
    };
    xhr.onerror = () => {
      xhrRef.current = null;
      setErrMsg('网络错误，请重试');
      setUploading(false);
    };
    xhr.onabort = () => {
      xhrRef.current = null;
      // 取消由调用方处理，不显示错误
    };

    xhr.send(fd);
  }

  const title = kind === 'avatar' ? '修改头像' : '修改背景';
  const hint =
    kind === 'avatar'
      ? '支持 jpg / png / webp / gif，最大 5MB，建议尺寸 256×256。'
      : '支持 jpg / png / webp / gif，最大 5MB，建议尺寸 1600×900。';

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // 上传中锁死，避免点 backdrop / Esc / Close 中途取消造成状态错乱
        if (!next && !uploading) onClose();
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/15 text-primary">
              {kind === 'avatar' ? (
                <UserCircle2 className="h-4 w-4" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
            </span>
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="pt-1 leading-relaxed">{hint}</DialogDescription>
        </DialogHeader>

        {/* 两块预览：左当前，右新图 */}
        <div className="grid grid-cols-2 gap-3">
          <PreviewBox
            label="当前"
            url={currentUrl ?? null}
            kind={kind}
            placeholder={
              kind === 'avatar' ? (
                <UserCircle2 className="h-8 w-8" />
              ) : (
                <ImageIcon className="h-8 w-8" />
              )
            }
          />
          <PreviewBox
            label={previewUrl ? '预览（新）' : '选择图片'}
            url={previewUrl}
            kind={kind}
            placeholder={<ImagePlus className="h-8 w-8 text-foreground/40" />}
            onClick={uploading ? undefined : pickFile}
            clickable={!uploading}
          />
        </div>

        {/* 错误 */}
        {errMsg && (
          <div className="inline-flex w-full items-start gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-relaxed">{errMsg}</span>
          </div>
        )}

        {/* 进度条 */}
        {uploading && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-foreground/65">
              <span className="inline-flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" />
                正在上传…
              </span>
              <span className="tabular-nums font-medium text-primary">{progress}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <DialogFooter className="pt-1">
          <Button type="button" variant="ghost" onClick={pickFile} disabled={uploading}>
            <ImagePlus className="mr-1 h-3.5 w-3.5" />
            {file ? '重新选择' : '选择图片'}
          </Button>
          <Button type="button" onClick={confirmUpload} disabled={!file || uploading}>
            {uploading ? (
              <>
                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                上传中…
              </>
            ) : (
              <>
                <Check className="mr-1 h-3.5 w-3.5" />
                确认修改
              </>
            )}
          </Button>
        </DialogFooter>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={onChangeFile}
        />
      </DialogContent>
    </Dialog>
  );
}

function PreviewBox({
  label,
  url,
  kind,
  placeholder,
  onClick,
  clickable,
}: {
  label: string;
  url: string | null;
  kind: AvatarBannerKind;
  placeholder: React.ReactNode;
  onClick?: () => void;
  clickable?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-center text-[10px] text-foreground/55">{label}</span>
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className={cn(
          'relative grid w-full place-items-center overflow-hidden rounded-xl border border-dashed border-border/60 bg-background/50 transition',
          kind === 'avatar' ? 'aspect-square' : 'aspect-[16/9]',
          clickable && 'cursor-pointer hover:border-primary/50 hover:bg-primary/5',
          !clickable && !onClick && 'cursor-default',
        )}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={label}
            className={cn(
              'h-full w-full object-cover',
              kind === 'avatar' && 'rounded-full',
            )}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="text-foreground/40">{placeholder}</span>
        )}
      </button>
    </div>
  );
}
