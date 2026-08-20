'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { Check, X, Trash2, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, api, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';
import { commentStatusZh } from '@/lib/status-zh';

type CommentStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SPAM';

interface CommentRow {
  id: string;
  content: string;
  status: CommentStatus;
  createdAt: string;
  ip: string | null;
  author: { displayName: string; username: string } | null;
  post: { title: string; slug: string; type: 'ARTICLE' | 'GAME' | 'PHOTO' };
}

const FILTERS: { value: CommentStatus | ''; label: string }[] = [
  { value: '', label: '全部' },
  { value: 'PENDING', label: '待审核' },
  { value: 'APPROVED', label: '已通过' },
  { value: 'REJECTED', label: '已拒绝' },
  { value: 'SPAM', label: '垃圾' },
];

export function CommentsClient() {
  const confirm = useConfirm();
  const [filter, setFilter] = useState<CommentStatus | ''>('');
  const [items, setItems] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const ids = useMemo(() => items.map((c) => c.id), [items]);
  const sel = useBulkSelection(ids);
  const [bulkBusy, startBulk] = useTransition();

  async function load() {
    setLoading(true);
    try {
      const r = await apiGet<{ items: CommentRow[] }>(
        `/api/admin/comments?${filter ? `status=${filter}` : ''}`,
      );
      setItems(r.items);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function setStatus(id: string, status: CommentStatus) {
    try {
      await api(`/api/admin/comments/${id}`, { method: 'PATCH', body: { status } });
      toast.success('已更新');
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '操作失败');
    }
  }

  async function remove(id: string) {
    if (
      !(await confirm({
        title: '删除该评论？',
        description: '同时删除所有子回复，不可恢复。',
        tone: 'danger',
        confirmText: '删除',
      }))
    )
      return;
    try {
      await apiDelete(`/api/admin/comments/${id}`);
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
        title: `删除 ${idsToDelete.length} 条评论？`,
        description: '所选评论及其所有子回复会一同删除，不可恢复。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{ deleted: number; requested: number }>('/api/admin/comments', {
          method: 'DELETE',
          body: { ids: idsToDelete },
        });
        toast.success(`已删除 ${r.deleted} 条（含子回复）`);
        sel.clear();
        load();
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : '批量删除失败');
      }
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">评论审核</h1>
          <p className="mt-1 text-xs text-foreground/55">
            <MessageSquare className="mr-1 inline h-3 w-3" />共 {items.length} 条
          </p>
        </div>
      </header>

      <div className="flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            onClick={() => setFilter(f.value)}
            className={`rounded-full px-3 py-1 text-xs ${
              filter === f.value
                ? 'bg-primary text-primary-foreground'
                : 'border border-border/60 text-foreground/65'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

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
        <div className="grid gap-2">
          <div className="skel h-20 rounded-2xl" />
          <div className="skel h-20 rounded-2xl" />
          <div className="skel h-20 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-10 text-center text-xs text-foreground/55">
          暂无评论
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((c) => {
            const checked = sel.isSelected(c.id);
            return (
              <li
                key={c.id}
                className={`rounded-2xl border p-4 shadow-card-soft ${
                  checked ? 'border-primary/40 bg-primary/[0.04]' : 'border-border/60 bg-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3 text-xs text-foreground/55">
                  <div className="flex items-center gap-2">
                    <RowCheckbox
                      checked={checked}
                      onChange={() => sel.toggle(c.id)}
                      aria-label="选择该评论"
                    />
                    <span>
                      {c.author?.displayName ?? '匿名'} · 在《{c.post.title}》留言 · {c.ip}
                    </span>
                  </div>
                  <span>{new Date(c.createdAt).toLocaleString('zh-CN')}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{c.content}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  {(() => {
                    const m = commentStatusZh(c.status);
                    return (
                      <span className={`rounded-full px-2 py-0.5 ${m.className}`}>{m.label}</span>
                    );
                  })()}
                  {c.status !== 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => setStatus(c.id, 'APPROVED')}
                      className="inline-flex items-center gap-1 rounded-full bg-matcha-500/15 px-2 py-0.5 text-matcha-700 hover:bg-matcha-500/25"
                    >
                      <Check className="h-3 w-3" />
                      通过
                    </button>
                  )}
                  {c.status !== 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => setStatus(c.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2 py-0.5 text-foreground/65 hover:bg-foreground/10"
                    >
                      <X className="h-3 w-3" />
                      拒绝
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(c.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive hover:bg-destructive/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    删除
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
