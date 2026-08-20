'use client';

/**
 * 页面列表（含多选 + 批量删除）。
 * 由 server `page.tsx` 查好数据序列化为 ISO 字符串后传进来；
 * 这里只负责渲染 + 客户端交互。
 */

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ScrollText, Pencil, Eye, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';
import { AdminEmptyRow, AdminStatusBadge } from '@/components/ui/admin-table';
import { pageUrl } from '@/lib/url';

export interface PageRow {
  id: string;
  title: string;
  slug: string;
  status: 'DRAFT' | 'PUBLISHED' | 'PRIVATE' | 'TRASH';
  publishedAtIso: string;
  author: { displayName: string };
}

export function PagesTable({ items }: { items: PageRow[] }) {
  const router = useRouter();
  const confirm = useConfirm();

  const ids = useMemo(() => items.map((it) => it.id), [items]);
  const sel = useBulkSelection(ids);

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [bulkBusy, startBulk] = useTransition();

  async function removeOne(id: string, title: string) {
    if (
      !(await confirm({
        title: '删除该页面？',
        description: `「${title}」将被永久删除，不可恢复。`,
        tone: 'danger',
        confirmText: '删除',
      }))
    )
      return;
    setPendingId(id);
    try {
      await apiDelete(`/api/admin/pages/${id}`);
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
        title: `删除 ${idsToDelete.length} 个页面？`,
        description: '所选页面将被永久删除，不可恢复。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{ deleted: number; requested: number }>('/api/admin/pages', {
          method: 'DELETE',
          body: { ids: idsToDelete },
        });
        toast.success(`已删除 ${r.deleted} 个`);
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

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft">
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
              <th className="px-3 py-2.5 text-left">状态</th>
              <th className="px-3 py-2.5 text-left">发布时间</th>
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {items.length === 0 ? (
              <AdminEmptyRow colSpan={6}>暂无页面，点右上角新建</AdminEmptyRow>
            ) : (
              items.map((p) => {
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
                        href={`/admin/pages/${p.id}/edit`}
                        className="line-clamp-1 font-medium hover:text-primary"
                      >
                        <ScrollText className="mr-1.5 inline h-3.5 w-3.5 text-foreground/40" />
                        {p.title}
                      </Link>
                      <div className="text-[11px] text-foreground/40">/{p.slug}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground/65">
                      {p.author.displayName}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <AdminStatusBadge status={p.status} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground/55">
                      {new Date(p.publishedAtIso).toLocaleString('zh-CN')}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={pageUrl(p.slug)}
                          target="_blank"
                          rel="noopener"
                          title="查看"
                          className="grid h-7 w-7 place-items-center rounded-md text-foreground/65 transition hover:bg-foreground/5 hover:text-primary"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/admin/pages/${p.id}/edit`}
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
