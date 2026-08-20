'use client';

import * as React from 'react';
import { Loader2, Search, Upload, X, Check, ImageIcon, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { apiGet, ApiError } from '@/lib/fetcher';

/**
 * WordPress 风格媒体选图弹窗
 *
 * 用法：
 * ```tsx
 * <MediaPickerDialog
 *   open={open}
 *   onClose={() => setOpen(false)}
 *   accept="image/*"
 *   onSelect={(url) => onChange(url)}
 * />
 * ```
 *
 * Tab 1（媒体库）：搜索 + 分页缩略图网格，点击选中 → 顶部高亮 → 「插入」回调返回 URL
 * Tab 2（上传）：拖拽区 + 点击选择，多文件批量上传，完成后自动切回媒体库并选中新文件
 */
interface MediaItem {
  id: string;
  url: string;
  filename: string;
  originalName: string;
  mime: string;
  size: number;
  createdAt: string;
}

interface ListResponse {
  items: MediaItem[];
  total: number;
  page: number;
  pageSize: number;
}

export function MediaPickerDialog({
  open,
  onClose,
  onSelect,
  accept = 'image/*',
  title = '从媒体库选择',
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  accept?: string;
  title?: string;
}) {
  const [tab, setTab] = React.useState<'library' | 'upload'>('library');
  const [items, setItems] = React.useState<MediaItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize] = React.useState(24);
  const [q, setQ] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  // 上传 tab 状态
  const [uploading, setUploading] = React.useState(false);
  const [drag, setDrag] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  // 拉列表
  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiGet<ListResponse>(
        `/api/admin/media?page=${page}&pageSize=${pageSize}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
      );
      // 仅保留与 accept 匹配的项（粗略：image/* 匹配 mime startsWith image/）
      const filtered =
        accept === 'image/*' ? r.items.filter((m) => m.mime.startsWith('image/')) : r.items;
      setItems(filtered);
      setTotal(r.total);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, q, accept]);

  React.useEffect(() => {
    if (!open) return;
    load();
  }, [open, load]);

  // ESC 关闭
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  async function uploadFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setUploading(true);
    const tid = toast.loading(`正在上传 ${arr.length} 个文件…`);
    let lastUrl: string | null = null;
    let lastId: string | null = null;
    let okCount = 0;
    try {
      for (const file of arr) {
        if (!file.type.startsWith('image/') && accept === 'image/*') {
          toast.error(`已跳过非图片: ${file.name}`);
          continue;
        }
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/admin/media', {
          method: 'POST',
          body: fd,
          credentials: 'include',
        });
        const j = (await res.json().catch(() => null)) as
          | { ok: true; data: { id: string; url: string } }
          | { ok: false; error?: { message?: string } }
          | null;
        if (!res.ok || !j || !j.ok) {
          throw new Error((j && !j.ok && j.error?.message) || `上传 ${file.name} 失败`);
        }
        lastUrl = j.data.url;
        lastId = j.data.id;
        okCount++;
      }
      toast.success(`已上传 ${okCount} 个文件`, { id: tid });
      // 切回库 tab + 刷新 + 选中最后一个
      setTab('library');
      setPage(1);
      await load();
      if (lastId) setSelectedId(lastId);
      void lastUrl; // 不直接 onSelect，给用户确认机会
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '上传失败', { id: tid });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function confirm() {
    const it = items.find((m) => m.id === selectedId);
    if (!it) {
      toast.error('请先选择一个文件');
      return;
    }
    onSelect(it.url);
    onClose();
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div
      data-state={open ? 'open' : 'closed'}
      aria-hidden={!open}
      className={cn(
        'fixed inset-0 z-50 grid place-items-center bg-black/65 p-4',
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        open ? 'opacity-100' : 'pointer-events-none opacity-0',
      )}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-border/60 bg-card shadow-card-float',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          open ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
        )}
        data-state={open ? 'open' : 'closed'}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <header className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-3">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full hover:bg-foreground/5"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Tab 切换 */}
        <div className="flex items-center gap-1 border-b border-border/40 px-5 py-2">
          <TabButton active={tab === 'library'} onClick={() => setTab('library')}>
            <ImageIcon className="mr-1 h-3.5 w-3.5" />
            媒体库
          </TabButton>
          <TabButton active={tab === 'upload'} onClick={() => setTab('upload')}>
            <Upload className="mr-1 h-3.5 w-3.5" />
            上传新文件
          </TabButton>
          <div className="ml-auto flex items-center gap-2">
            {tab === 'library' && (
              <button
                type="button"
                onClick={load}
                disabled={loading}
                className="grid h-8 w-8 place-items-center rounded-full text-foreground/55 hover:bg-foreground/5 hover:text-foreground"
                title="刷新列表"
              >
                <RotateCw className={cn('h-4 w-4', loading && 'animate-spin')} />
              </button>
            )}
          </div>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-hidden">
          {tab === 'library' ? (
            <div className="flex h-full flex-col">
              <div className="border-b border-border/40 px-5 py-3">
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPage(1);
                    load();
                  }}
                  className="flex h-9 items-center gap-2 rounded-full border border-border/60 bg-background px-3"
                >
                  <Search className="h-3.5 w-3.5 text-foreground/40" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="按文件名搜索"
                    className="flex-1 bg-transparent text-sm focus:outline-none"
                  />
                </form>
              </div>

              <div className="flex-1 overflow-auto p-5">
                {loading && items.length === 0 ? (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div key={i} className="skel aspect-square rounded-xl" />
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <div className="grid place-items-center rounded-2xl border border-dashed border-border/60 bg-card/40 p-12 text-center">
                    <ImageIcon className="mb-2 h-8 w-8 text-foreground/30" />
                    <p className="text-sm text-foreground/60">媒体库为空</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => setTab('upload')}
                    >
                      <Upload className="mr-1 h-3.5 w-3.5" />
                      上传第一张图片
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                    {items.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        onDoubleClick={() => {
                          setSelectedId(m.id);
                          onSelect(m.url);
                          onClose();
                        }}
                        className={cn(
                          'group relative aspect-square overflow-hidden rounded-xl border-2 bg-foreground/[0.03] transition-all',
                          selectedId === m.id
                            ? 'border-primary ring-2 ring-primary/30'
                            : 'border-transparent hover:border-border',
                        )}
                        title={m.originalName}
                      >
                        {m.mime.startsWith('image/') ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.url}
                            alt={m.originalName}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="grid h-full w-full place-items-center bg-muted text-foreground/40">
                            <ImageIcon className="h-8 w-8" />
                          </span>
                        )}
                        {selectedId === m.id && (
                          <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <span className="absolute inset-x-0 bottom-0 line-clamp-1 bg-black/50 px-1.5 py-0.5 text-[10px] text-white opacity-0 transition group-hover:opacity-100">
                          {m.originalName}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 分页 */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border/40 px-5 py-2 text-xs">
                  <span className="text-foreground/55">
                    共 {total} 项 · 第 {page} / {totalPages} 页
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      上一页
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages || loading}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid h-full place-items-center p-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files);
                }}
                onClick={() => fileRef.current?.click()}
                className={cn(
                  'grid w-full max-w-2xl cursor-pointer place-items-center rounded-3xl border-2 border-dashed p-12 transition-all',
                  drag
                    ? 'border-primary bg-primary/5 ring-4 ring-primary/15'
                    : 'border-border/60 hover:border-primary/60 hover:bg-foreground/[0.02]',
                )}
              >
                <input
                  ref={fileRef}
                  type="file"
                  hidden
                  multiple
                  accept={accept}
                  onChange={(e) => e.target.files && uploadFiles(e.target.files)}
                />
                {uploading ? (
                  <>
                    <Loader2 className="mb-3 h-10 w-10 animate-spin text-primary" />
                    <p className="font-display text-base font-semibold">正在上传…</p>
                  </>
                ) : (
                  <>
                    <span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary">
                      <Upload className="h-7 w-7" />
                    </span>
                    <p className="font-display text-base font-semibold">拖拽文件到这里</p>
                    <p className="mt-1 text-sm text-foreground/55">
                      或点击选择文件 · 支持多选 · 单文件 ≤ 100MB
                    </p>
                    <Button type="button" variant="secondary" size="sm" className="mt-4">
                      <Upload className="mr-1 h-3.5 w-3.5" />
                      选择文件
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 底栏（仅 library tab 时显示插入按钮） */}
        {tab === 'library' && (
          <footer className="flex items-center justify-between gap-3 border-t border-border/50 px-5 py-3">
            <div className="text-xs text-foreground/55">
              {selectedId ? (
                <>
                  已选中 ·{' '}
                  <span className="font-mono text-foreground/80">
                    {items.find((m) => m.id === selectedId)?.originalName}
                  </span>
                </>
              ) : (
                '在网格中点击选择，双击直接插入'
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button type="button" onClick={confirm} disabled={!selectedId}>
                <Check className="mr-1 h-3.5 w-3.5" />
                插入
              </Button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center rounded-full px-3 text-xs font-medium transition-colors',
        active ? 'bg-primary text-primary-foreground' : 'text-foreground/65 hover:bg-foreground/5',
      )}
    >
      {children}
    </button>
  );
}
