'use client';

/**
 * 文章列表（含多选 + 批量删除）。
 * 由 server 端 `page.tsx` 查询好数据，序列化为 ISO 后传进来；这里只负责渲染 + 客户端交互。
 *
 * 单行删除按钮保留 —— 大多数场景下单删比多选更快。
 * 批量删除：勾上几行后，顶部出现工具栏；调 DELETE /api/admin/posts，body 为 { ids }。
 */

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Gamepad2, ImageIcon, Pencil, Eye, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';
import {
  AdminEmptyRow,
  AdminMobileCard,
  AdminMobileCardList,
  AdminMobileField,
  AdminStatusBadge,
} from '@/components/ui/admin-table';
import { postUrl } from '@/lib/url';

const TYPE_ICON = {
  ARTICLE: FileText,
  GAME: Gamepad2,
  PHOTO: ImageIcon,
} as const;

export interface PostRow {
  id: string;
  numericId: number;
  type: 'ARTICLE' | 'GAME' | 'PHOTO';
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'PRIVATE' | 'TRASH';
  title: string;
  slug: string;
  pinned: boolean;
  publishedAtIso: string;
  author: { displayName: string };
  category: { name: string } | null;
  commentCount: number;
}

export function PostsTable({ items }: { items: PostRow[] }) {
  const router = useRouter();
  const confirm = useConfirm();

  const ids = useMemo(() => items.map((it) => it.id), [items]);
  const sel = useBulkSelection(ids);

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [bulkBusy, startBulk] = useTransition();

  async function removeOne(id: string, title: string) {
    if (
      !(await confirm({
        title: '删除该文章？',
        description: `「${title}」将被永久删除，不可恢复。`,
        tone: 'danger',
        confirmText: '删除',
      }))
    )
      return;
    setPendingId(id);
    try {
      await apiDelete(`/api/admin/posts/${id}`);
      toast.success('已删除');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败');
    } finally {
      setPendingId(null);
    }
  }

  async function removeBulk() {
    const idsToDelete = sel.selectedIds;
    if (idsToDelete.length === 0) return;
    if (
      !(await confirm({
        title: `删除 ${idsToDelete.length} 篇文章？`,
        description: '所选文章将被永久删除，关联的评论、下载源、图片画廊也会一并清理，不可恢复。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{ deleted: number; requested: number }>('/api/admin/posts', {
          method: 'DELETE',
          body: { ids: idsToDelete },
        });
        toast.success(`已删除 ${r.deleted} 篇`);
        sel.clear();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : '批量删除失败');
      }
    });
  }

  return (
    <div className="space-y-3">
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

      {items.length === 0 ? (
        <AdminMobileCardList>
          <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-8 text-center text-xs text-foreground/55">
            暂无文章
          </div>
        </AdminMobileCardList>
      ) : (
        <AdminMobileCardList>
          {items.map((p) => {
            const Icon = TYPE_ICON[p.type];
            const checked = sel.isSelected(p.id);
            return (
              <AdminMobileCard key={p.id} selected={checked}>
                <div className="flex items-start gap-3">
                  <RowCheckbox
                    checked={checked}
                    onChange={() => sel.toggle(p.id)}
                    aria-label={`选择「${p.title}」`}
                    className="mt-1"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/posts/${p.id}/edit`}
                      className="line-clamp-2 font-medium hover:text-primary"
                    >
                      <Icon className="mr-1.5 inline h-3.5 w-3.5 text-foreground/40" />
                      {p.title}
                      {p.pinned && (
                        <span className="ml-1.5 rounded bg-primary/10 px-1 text-[10px] text-primary">
                          置顶
                        </span>
                      )}
                    </Link>
                    <div className="mt-1 line-clamp-1 text-[11px] text-foreground/40">
                      /{p.slug}
                    </div>
                  </div>
                  <AdminStatusBadge status={p.status} />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <AdminMobileField label="作者">{p.author.displayName}</AdminMobileField>
                  <AdminMobileField label="分类">{p.category?.name ?? '—'}</AdminMobileField>
                  <AdminMobileField label="评论">{p.commentCount}</AdminMobileField>
                  <AdminMobileField label="发布时间">
                    {new Date(p.publishedAtIso).toLocaleString('zh-CN')}
                  </AdminMobileField>
                </div>

                <div className="mt-3 flex justify-end gap-1">
                  <Link
                    href={postUrl(p.numericId)}
                    target="_blank"
                    rel="noopener"
                    title="查看"
                    className="grid h-8 w-8 place-items-center rounded-md text-foreground/65 transition hover:bg-foreground/5 hover:text-primary"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={`/admin/posts/${p.id}/edit`}
                    title="编辑"
                    className="grid h-8 w-8 place-items-center rounded-md text-foreground/65 transition hover:bg-foreground/5 hover:text-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    disabled={pendingId === p.id}
                    onClick={() => removeOne(p.id, p.title)}
                    title="删除"
                    className="grid h-8 w-8 place-items-center rounded-md text-foreground/65 transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </AdminMobileCard>
            );
          })}
        </AdminMobileCardList>
      )}

      <div className="hidden overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-border/60 bg-muted/40 text-xs text-foreground/55">
            <tr>
              <th className="w-9 px-3 py-2.5">
                <RowCheckbox
                  checked={sel.allSelected}
                  indeterminate={sel.someSelected}
                  onChange={sel.toggleAll}
                  aria-label="全选当前页"
                />
              </th>
              <th className="px-4 py-2.5 text-left">标题</th>
              <th className="px-3 py-2.5 text-left">作者</th>
              <th className="px-3 py-2.5 text-left">分类</th>
              <th className="px-3 py-2.5 text-left">状态</th>
              <th className="px-3 py-2.5 text-left">发布时间</th>
              <th className="px-3 py-2.5 text-right">评论</th>
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {items.length === 0 ? (
              <AdminEmptyRow colSpan={8}>暂无文章</AdminEmptyRow>
            ) : (
              items.map((p) => {
                const Icon = TYPE_ICON[p.type];
                const checked = sel.isSelected(p.id);
                return (
                  <tr
                    key={p.id}
                    className={checked ? 'bg-primary/[0.04]' : 'hover:bg-foreground/[0.03]'}
                  >
                    <td className="px-3 py-2.5">
                      <RowCheckbox
                        checked={checked}
                        onChange={() => sel.toggle(p.id)}
                        aria-label={`选择「${p.title}」`}
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/admin/posts/${p.id}/edit`}
                        className="line-clamp-1 font-medium hover:text-primary"
                      >
                        <Icon className="mr-1.5 inline h-3.5 w-3.5 text-foreground/40" />
                        {p.title}
                        {p.pinned && (
                          <span className="ml-1.5 rounded bg-primary/10 px-1 text-[10px] text-primary">
                            置顶
                          </span>
                        )}
                      </Link>
                      <div className="text-[11px] text-foreground/40">/{p.slug}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground/65">
                      {p.author.displayName}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground/65">
                      {p.category?.name ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <AdminStatusBadge status={p.status} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground/55">
                      {new Date(p.publishedAtIso).toLocaleString('zh-CN')}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs">{p.commentCount}</td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={postUrl(p.numericId)}
                          target="_blank"
                          rel="noopener"
                          title="查看"
                          className="grid h-7 w-7 place-items-center rounded-md text-foreground/65 transition hover:bg-foreground/5 hover:text-primary"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/admin/posts/${p.id}/edit`}
                          title="编辑"
                          className="grid h-7 w-7 place-items-center rounded-md text-foreground/65 transition hover:bg-foreground/5 hover:text-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          disabled={pendingId === p.id}
                          onClick={() => removeOne(p.id, p.title)}
                          title="删除"
                          className="grid h-7 w-7 place-items-center rounded-md text-foreground/65 transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
