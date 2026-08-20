'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Film,
  ImageIcon,
  Link2,
  Loader2,
  Paperclip,
  RotateCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiGet, ApiError } from '@/lib/fetcher';
import { cn } from '@/lib/utils';
const URL_RE = /https?:\/\/[^\s<>'"]+/gi;

type MediaKind = 'image' | 'video' | 'file';
type Tab = 'library' | 'upload' | 'url';

export interface EditorMediaInsertItem {
  url: string;
  label?: string;
  kind?: MediaKind;
}

interface MediaItem {
  id: string;
  url: string;
  filename: string;
  originalName: string;
  mime: string;
  size: number;
  alt: string | null;
  title: string | null;
  createdAt: string;
}

interface ListResponse {
  items: MediaItem[];
  total: number;
  page: number;
  pageSize: number;
}

function detectKind(input: string): MediaKind {
  if (input.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|heic|svg)(\?.*)?$/i.test(input)) {
    return 'image';
  }
  if (input.startsWith('video/') || /\.(mp4|webm|m3u8)(\?.*)?$/i.test(input)) return 'video';
  return 'file';
}

function extractUrls(text: string): string[] {
  return Array.from(
    new Set((text.match(URL_RE) ?? []).map((u) => u.replace(/[),.;。；，]+$/, ''))),
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function mediaKindQuery(kind: 'all' | MediaKind): string {
  if (kind === 'image') return 'image';
  if (kind === 'video') return 'video';
  if (kind === 'file') return 'document';
  return '';
}

export function EditorMediaDialog({
  open,
  onClose,
  onInsert,
  uploadFile,
}: {
  open: boolean;
  onClose: () => void;
  onInsert: (items: EditorMediaInsertItem[]) => void;
  uploadFile?: (file: File) => Promise<string>;
}) {
  const [tab, setTab] = useState<Tab>('library');
  const [kind, setKind] = useState<'all' | MediaKind>('all');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(24);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [urlText, setUrlText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (q.trim()) params.set('q', q.trim());
      const apiKind = mediaKindQuery(kind);
      if (apiKind) params.set('kind', apiKind);
      const r = await apiGet<ListResponse>(`/api/admin/media?${params.toString()}`);
      setItems(r.items);
      setTotal(r.total);
      setPage(r.page);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '媒体库加载失败');
    } finally {
      setLoading(false);
    }
  }, [kind, open, page, pageSize, q]);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [load, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set());
  }, [kind, open, q]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function insertLibraryItems(itemsToInsert = selectedItems) {
    if (!itemsToInsert.length) {
      toast.error('请先选择媒体');
      return;
    }
    onInsert(
      itemsToInsert.map((item) => ({
        url: item.url,
        label: item.alt || item.title || item.originalName,
        kind: detectKind(item.mime),
      })),
    );
    onClose();
  }

  async function uploadFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (!arr.length || !uploadFile) return;
    setUploading(true);
    const tid = toast.loading(`正在上传 ${arr.length} 个文件…`);
    const inserted: EditorMediaInsertItem[] = [];
    try {
      for (const file of arr) {
        const url = await uploadFile(file);
        inserted.push({ url, label: file.name, kind: detectKind(file.type || file.name) });
      }
      toast.success(`已上传 ${inserted.length} 个文件`, { id: tid });
      onInsert(inserted);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '上传失败', { id: tid });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function insertUrlItems() {
    const urls = extractUrls(urlText);
    if (!urls.length) {
      toast.error('请至少输入一个 http/https URL');
      return;
    }
    const accepted = urls.filter((url) => {
      try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    });
    if (!accepted.length) return;
    onInsert(accepted.map((url) => ({ url, kind: kind === 'all' ? undefined : kind })));
    onClose();
    setUrlText('');
  }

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
        <header className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-3">
          <div>
            <h2 className="font-display text-lg font-bold">插入媒体</h2>
            <p className="mt-0.5 text-xs text-foreground/55">
              从媒体库选择，拖拽上传，或切换 URL 手动插入图片 / 视频 / 文件链接
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full hover:bg-foreground/5"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-2 border-b border-border/40 px-5 py-2">
          <TabButton active={tab === 'library'} onClick={() => setTab('library')}>
            <ImageIcon className="mr-1 h-3.5 w-3.5" />
            媒体库
          </TabButton>
          <TabButton
            active={tab === 'upload'}
            onClick={() => setTab('upload')}
            disabled={!uploadFile}
          >
            <Upload className="mr-1 h-3.5 w-3.5" />
            上传
          </TabButton>
          <TabButton active={tab === 'url'} onClick={() => setTab('url')}>
            <Link2 className="mr-1 h-3.5 w-3.5" />
            URL
          </TabButton>
          <Select
            value={kind}
            onValueChange={(v) => {
              setKind(v as 'all' | MediaKind);
              setPage(1);
            }}
          >
            <SelectTrigger className="ml-auto h-8 w-36 rounded-full text-xs" aria-label="媒体类型">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">自动识别</SelectItem>
              <SelectItem value="image">图片</SelectItem>
              <SelectItem value="video">视频</SelectItem>
              <SelectItem value="file">文件 / 链接</SelectItem>
            </SelectContent>
          </Select>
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

        <div className="flex-1 overflow-hidden">
          {tab === 'library' && (
            <div className="flex h-full flex-col">
              <div className="border-b border-border/40 px-5 py-3">
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPage(1);
                    void load();
                  }}
                  className="flex h-9 items-center gap-2 rounded-full border border-border/60 bg-background px-3"
                >
                  <Search className="h-3.5 w-3.5 text-foreground/40" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="按文件名搜索媒体库"
                    className="flex-1 bg-transparent text-sm focus:outline-none"
                  />
                </form>
              </div>

              <div className="flex-1 overflow-auto p-5">
                {loading && items.length === 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div key={i} className="skel aspect-square rounded-xl" />
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <div className="grid place-items-center rounded-2xl border border-dashed border-border/60 bg-card/40 p-12 text-center">
                    <Paperclip className="mb-2 h-8 w-8 text-foreground/30" />
                    <p className="text-sm text-foreground/60">没有找到可插入的媒体</p>
                    {uploadFile && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => setTab('upload')}
                      >
                        <Upload className="mr-1 h-3.5 w-3.5" />
                        上传新文件
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {items.map((item) => {
                      const selected = selectedIds.has(item.id);
                      const itemKind = detectKind(item.mime);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleSelected(item.id)}
                          onDoubleClick={() => insertLibraryItems([item])}
                          className={cn(
                            'group relative overflow-hidden rounded-xl border-2 bg-foreground/[0.03] text-left transition-all',
                            selected
                              ? 'border-primary ring-2 ring-primary/30'
                              : 'border-transparent hover:border-border',
                          )}
                          title={item.originalName}
                        >
                          <div className="aspect-square overflow-hidden bg-muted">
                            {item.mime.startsWith('image/') ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.url}
                                alt={item.alt || item.originalName}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="grid h-full w-full place-items-center text-foreground/40">
                                {itemKind === 'video' ? (
                                  <Film className="h-8 w-8" />
                                ) : (
                                  <FileText className="h-8 w-8" />
                                )}
                              </span>
                            )}
                          </div>
                          <div className="space-y-0.5 px-2 py-1.5">
                            <div className="line-clamp-1 text-[11px] font-medium">
                              {item.originalName}
                            </div>
                            <div className="text-[10px] text-foreground/45">
                              {formatSize(item.size)}
                            </div>
                          </div>
                          {selected && (
                            <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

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
            </div>
          )}

          {tab === 'upload' && uploadFile && (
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
                  if (e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files);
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
                  accept="image/*,video/*,audio/*,application/pdf,.zip,.rar,.7z,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  onChange={(e) => e.target.files && void uploadFiles(e.target.files)}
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
                    <p className="font-display text-base font-semibold">
                      拖拽图片、视频或文件到这里
                    </p>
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

          {tab === 'url' && (
            <div className="flex h-full flex-col p-5">
              <div className="rounded-2xl border border-border/60 bg-background/60 p-4">
                <label className="text-xs font-medium text-foreground/70">URL 列表</label>
                <Textarea
                  value={urlText}
                  onChange={(e) => setUrlText(e.target.value)}
                  placeholder="每行一个 URL，例如：\nhttps://example.com/a.jpg\nhttps://example.com/video.mp4\nhttps://example.com/file.zip"
                  rows={8}
                  className="mt-2"
                />
                <p className="mt-2 text-xs text-foreground/50">
                  类型选择“自动识别”时会按扩展名判断：图片插入图片，mp4/webm/m3u8
                  插入视频，其它作为链接插入。
                </p>
              </div>
              <div className="mt-auto flex justify-end gap-2 border-t border-border/40 pt-3">
                <Button type="button" variant="ghost" onClick={onClose}>
                  取消
                </Button>
                <Button type="button" onClick={insertUrlItems}>
                  <Link2 className="mr-1 h-3.5 w-3.5" />
                  插入 URL
                </Button>
              </div>
            </div>
          )}
        </div>

        {tab === 'library' && (
          <footer className="flex items-center justify-between gap-3 border-t border-border/50 px-5 py-3">
            <div className="text-xs text-foreground/55">
              {selectedItems.length
                ? `已选择 ${selectedItems.length} 个媒体`
                : '点击选择，双击直接插入'}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button
                type="button"
                onClick={() => insertLibraryItems()}
                disabled={!selectedItems.length}
              >
                <Check className="mr-1 h-3.5 w-3.5" />
                插入选中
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
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center rounded-full px-3 text-xs font-medium transition-colors',
        active ? 'bg-primary text-primary-foreground' : 'text-foreground/65 hover:bg-foreground/5',
        disabled && 'cursor-not-allowed opacity-40',
      )}
    >
      {children}
    </button>
  );
}
