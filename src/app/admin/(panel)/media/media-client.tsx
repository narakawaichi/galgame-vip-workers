'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  Upload,
  Trash2,
  Copy,
  ImageIcon,
  Search,
  Pencil,
  X,
  Save,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiGet, apiDelete, api, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';

interface MediaRow {
  id: string;
  url: string;
  filename: string;
  originalName: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string | null;
  title: string | null;
  driver: string;
  objectKey: string;
  createdAt: string;
  uploader: { displayName: string } | null;
}

interface UploadResponse {
  ok?: boolean;
  error?: { message?: string };
}

function formatSize(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function MediaClient() {
  const confirm = useConfirm();
  const [items, setItems] = useState<MediaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(24);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = useMemo(() => items.map((it) => it.id), [items]);
  const sel = useBulkSelection(ids);
  const [bulkBusy, startBulk] = useTransition();

  async function load(
    nextPage = page,
    filters: { q?: string; kind?: string } = { q, kind },
    nextPageSize = pageSize,
  ) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(nextPageSize),
      });
      if (filters.q?.trim()) params.set('q', filters.q.trim());
      if (filters.kind) params.set('kind', filters.kind);
      const r = await apiGet<{ items: MediaRow[]; total: number; page: number; pageSize: number }>(
        `/api/admin/media?${params.toString()}`,
      );
      setItems(r.items);
      setTotal(r.total);
      setPage(r.page);
      sel.clear();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    const emptyFilters = { q: '', kind: '' };
    setQ('');
    setKind('');
    setPage(1);
    void load(1, emptyFilters);
  }

  function gotoPage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page || loading) return;
    void load(nextPage);
  }

  function changePageSize(nextPageSize: number) {
    setPageSize(nextPageSize);
    setPage(1);
    void load(1, undefined, nextPageSize);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const tid = toast.loading(`正在上传 ${files.length} 个文件…`);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
        const json = (await res.json()) as UploadResponse;
        if (!json.ok) throw new Error(json.error?.message ?? '上传失败');
      }
      toast.success('已上传', { id: tid });
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '上传失败', { id: tid });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function remove(id: string) {
    if (
      !(await confirm({
        title: '删除该文件？',
        description: '删除后引用了该文件的文章可能出现破图，此操作不可恢复。',
        tone: 'danger',
        confirmText: '删除文件',
      }))
    )
      return;
    try {
      await apiDelete(mediaApiPath(id));
      toast.success('已删除');
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败');
    }
  }

  async function removeBulk() {
    const idsToDelete = sel.selectedIds;
    if (idsToDelete.length === 0) return;
    if (
      !(await confirm({
        title: `删除 ${idsToDelete.length} 个文件？`,
        description: '底层对象会一并尽力删除；引用过该文件的文章可能出现破图。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{
          deleted: number;
          requested: number;
          storageFailures?: Array<{ id: string; message: string }>;
        }>('/api/admin/media', {
          method: 'DELETE',
          body: {
            ids: idsToDelete,
            ...(idsToDelete.length > 50 ? { confirmation: 'CONFIRM_DELETE' } : {}),
          },
        });
        if (r.storageFailures?.length) {
          toast.warning(
            `已删除 ${r.deleted} 个；${r.storageFailures.length} 个 R2 文件删除失败，可重新选择后重试`,
          );
        } else {
          toast.success(`已删除 ${r.deleted} 个`);
        }
        sel.clear();
        load();
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : '批量删除失败');
      }
    });
  }

  function copyUrl(url: string) {
    navigator.clipboard.writeText(url).then(() => toast.success('已复制 URL'));
  }

  function mediaApiPath(id: string) {
    return `/api/admin/media/${encodeURIComponent(id)}`;
  }

  // ── alt / title 编辑模态状态 ──
  const [editing, setEditing] = useState<MediaRow | null>(null);
  const [editAlt, setEditAlt] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [saving, setSaving] = useState(false);

  function openEdit(m: MediaRow) {
    setEditing(m);
    setEditAlt(m.alt ?? '');
    setEditTitle(m.title ?? '');
  }
  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    try {
      const updated = await api<MediaRow>(mediaApiPath(editing.id), {
        method: 'PATCH',
        body: { alt: editAlt.trim() || null, title: editTitle.trim() || null },
      });
      // 局部刷新而不是整页 reload
      setItems((prev) =>
        prev.map((it) =>
          it.id === editing.id || it.objectKey === updated.objectKey ? { ...it, ...updated } : it,
        ),
      );
      toast.success('已保存');
      setEditing(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">媒体库</h1>
          <p className="mt-1 text-xs text-foreground/55">
            统一管理上传到 Cloudflare R2 的图片、视频和附件
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={(e) => upload(e.target.files)}
            accept="image/*,video/*,audio/*,application/pdf"
          />
          <Button onClick={() => fileRef.current?.click()} disabled={uploading}>
            <Upload className="mr-1 h-3.5 w-3.5" />
            上传
          </Button>
        </div>
      </header>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void load(1);
        }}
        className="grid gap-3 rounded-2xl border border-border/60 bg-card p-3 shadow-card-soft lg:grid-cols-[1fr_140px_auto_auto]"
      >
        <label className="flex h-10 items-center gap-2 rounded-xl border border-border/50 bg-background px-3">
          <Search className="h-4 w-4 text-foreground/40" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索文件名"
            className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
          />
        </label>
        <Select value={kind || 'all'} onValueChange={(v) => setKind(v === 'all' ? '' : v)}>
          <SelectTrigger className="h-10 text-xs" aria-label="媒体类型">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部类型</SelectItem>
            <SelectItem value="image">图片</SelectItem>
            <SelectItem value="video">视频</SelectItem>
            <SelectItem value="audio">音频</SelectItem>
            <SelectItem value="document">文档</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" disabled={loading}>
          筛选
        </Button>
        <Button type="button" variant="outline" onClick={resetFilters} disabled={loading}>
          重置
        </Button>
      </form>

      <BulkActionBar
        count={sel.count}
        allVisible={items.length}
        onSelectAll={sel.selectAll}
        onClear={sel.clear}
        primaryAction={{
          label: `删除所选 (${sel.count})`,
          onClick: removeBulk,
          tone: 'danger',
          busy: bulkBusy,
        }}
      />

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="skel aspect-square rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-10 text-center text-xs text-foreground/55">
          媒体库为空
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((m) => {
            const checked = sel.isSelected(m.id);
            return (
              <div
                key={m.id}
                className={`group relative overflow-hidden rounded-2xl border shadow-card-soft transition ${
                  checked
                    ? 'border-primary bg-card ring-2 ring-primary/40'
                    : 'border-border/60 bg-card'
                }`}
              >
                {/* 左上角选择框：默认 hover 才显示，选中后常亮 */}
                <label
                  className={`absolute left-2 top-2 z-10 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-card/85 backdrop-blur transition ${
                    checked
                      ? 'opacity-100'
                      : 'opacity-0 focus-within:opacity-100 group-hover:opacity-100'
                  }`}
                >
                  <RowCheckbox
                    checked={checked}
                    onChange={() => sel.toggle(m.id)}
                    aria-label={`选择「${m.originalName}」`}
                  />
                </label>
                {m.mime.startsWith('image/') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.url}
                    alt={m.originalName}
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full object-cover"
                  />
                ) : (
                  <div className="grid aspect-square place-items-center bg-muted">
                    <ImageIcon className="h-10 w-10 text-foreground/30" />
                  </div>
                )}
                <div className="px-2 py-1.5 text-[11px]">
                  <div className="line-clamp-1 font-medium" title={m.originalName}>
                    {m.originalName}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-foreground/45">
                    <span>{formatSize(m.size)}</span>
                    <span>R2</span>
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0 flex translate-y-full items-center justify-between bg-black/55 px-2 py-1.5 text-white opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => copyUrl(m.url)}
                    className="inline-flex items-center gap-1 text-[11px] hover:text-primary"
                  >
                    <Copy className="h-3 w-3" />
                    URL
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="inline-flex items-center gap-1 text-[11px] hover:text-primary"
                  >
                    <Pencil className="h-3 w-3" />
                    编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(m.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:text-red-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    删除
                  </button>
                </div>
                {/* 已设置 alt 的小角标（移到右下避开左上角的选择框） */}
                {m.alt && (
                  <span
                    title={`alt: ${m.alt}`}
                    className="absolute bottom-9 right-2 rounded-md bg-emerald-500/85 px-1.5 py-0.5 text-[10px] font-medium text-white shadow"
                  >
                    alt
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-2xl border border-border/50 bg-card/70 px-4 py-3 text-xs text-foreground/60 sm:flex-row sm:items-center sm:justify-between">
        <span>
          共 <span className="font-semibold text-foreground/85">{total}</span> 个媒体
          {total > 0 && (
            <>
              ，当前显示 {from}–{to}
            </>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1 text-[11px] text-foreground/50">
            每页
            <Select
              value={String(pageSize)}
              onValueChange={(v) => changePageSize(Number(v))}
              disabled={loading}
            >
              <SelectTrigger className="h-8 w-20 rounded-lg text-[11px]" aria-label="每页显示数量">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="24">24</SelectItem>
                <SelectItem value="48">48</SelectItem>
                <SelectItem value="72">72</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => gotoPage(page - 1)}
            disabled={loading || page <= 1}
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" />
            上一页
          </Button>
          <span className="min-w-16 text-center text-[11px] text-foreground/55">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => gotoPage(page + 1)}
            disabled={loading || page >= totalPages}
          >
            下一页
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* alt / title 编辑模态 */}
      {editing && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 animate-in fade-in-0"
          data-state="open"
          onClick={() => !saving && setEditing(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-card-float animate-in fade-in-0 zoom-in-95"
            data-state="open"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold">编辑媒体元信息</h2>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-foreground/55">
                  {editing.originalName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setEditing(null)}
                aria-label="关闭"
                className="rounded-md p-1 text-foreground/55 hover:bg-foreground/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 预览 */}
            {editing.mime.startsWith('image/') && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={editing.url}
                alt={editAlt || editing.originalName}
                className="mt-3 max-h-48 w-full rounded-xl border border-border/40 object-contain"
              />
            )}

            <div className="mt-4 space-y-3">
              <div>
                <Label className="text-[11px] text-foreground/60">Alt 文本（无障碍 + SEO）</Label>
                <Input
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  placeholder="图片内容描述，盲人辅助阅读和搜索引擎都依赖此字段"
                  maxLength={500}
                  className="mt-1 text-sm"
                />
                <p className="mt-1 text-[10px] text-foreground/45">
                  留空时插入图片会回退到原文件名作 alt
                </p>
              </div>
              <div>
                <Label className="text-[11px] text-foreground/60">
                  Title 文本（鼠标悬停 tooltip）
                </Label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="鼠标停留时显示的文字（可空）"
                  maxLength={200}
                  className="mt-1 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditing(null)}
                disabled={saving}
              >
                取消
              </Button>
              <Button type="button" size="sm" onClick={saveEdit} disabled={saving}>
                <Save className="mr-1 h-3.5 w-3.5" />
                {saving ? '保存中…' : '保存'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
