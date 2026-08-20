'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Check, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { apiDelete, apiGet, apiPatch, ApiError } from '@/lib/fetcher';

interface Report {
  id: string;
  reason: string | null;
  ip: string | null;
  createdAt: string;
  resolved: boolean;
  resolvedAt: string | null;
  link: {
    id: string;
    label: string | null;
    url: string | null;
    kind: string | null;
  } | null;
  post: { id: string; numericId: number | null; title: string; type: string };
}

export function DownloadReportsClient() {
  const [items, setItems] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'0' | '1'>('0');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: Report[] }>(
        `/api/admin/download-reports?resolved=${filter}`,
      );
      setItems(data.items);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '加载反馈失败');
    } finally {
      setLoading(false);
    }
  }, [filter]);
  useEffect(() => {
    void load();
  }, [load]);
  async function resolve(id: string, resolved: boolean) {
    try {
      await apiPatch(`/api/admin/download-reports/${id}`, { resolved });
      setItems((rows) =>
        rows
          .map((row) =>
            row.id === id
              ? { ...row, resolved, resolvedAt: resolved ? new Date().toISOString() : null }
              : row,
          )
          .filter((row) => row.resolved === (filter === '1')),
      );
      toast.success(resolved ? '已标记为已处理' : '已恢复为待处理');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '操作失败');
    }
  }
  async function remove(id: string) {
    try {
      await apiDelete(`/api/admin/download-reports/${id}`);
      setItems((rows) => rows.filter((row) => row.id !== id));
      toast.success('反馈已删除');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '删除失败');
    }
  }
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">资源失效反馈</h1>
          <p className="mt-1 text-xs text-foreground/55">处理用户提交的下载链接问题。</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter('0')}
            className={`rounded-full px-3 py-1.5 text-xs ${filter === '0' ? 'bg-primary text-primary-foreground' : 'border border-border/60'}`}
          >
            待处理
          </button>
          <button
            type="button"
            onClick={() => setFilter('1')}
            className={`rounded-full px-3 py-1.5 text-xs ${filter === '1' ? 'bg-primary text-primary-foreground' : 'border border-border/60'}`}
          >
            已处理
          </button>
        </div>
      </header>
      {loading ? (
        <div className="grid place-items-center py-20 text-sm text-foreground/50">
          <Loader2 className="mb-2 h-5 w-5 animate-spin" />
          加载中
        </div>
      ) : items.length ? (
        <div className="space-y-3">
          {items.map((row) => (
            <article
              key={row.id}
              className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={
                      row.post.numericId
                        ? `/${row.post.numericId}.html`
                        : `/admin/posts/${row.post.id}/edit`
                    }
                    target={row.post.numericId ? '_blank' : undefined}
                    className="font-medium hover:text-primary"
                  >
                    {row.post.title}
                  </Link>
                  <p className="mt-1 text-xs text-foreground/55">
                    {row.link?.label || '链接已删除'} ·{' '}
                    {new Date(row.createdAt).toLocaleString('zh-CN', { hour12: false })}
                  </p>
                </div>
                <span className="text-xs text-amber-600">
                  <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                  待确认
                </span>
              </div>
              {row.reason && (
                <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-sm text-foreground/75">
                  {row.reason}
                </p>
              )}
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => void remove(row.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </Button>
                <Button size="sm" onClick={() => void resolve(row.id, !row.resolved)}>
                  <Check className="h-3.5 w-3.5" />
                  {row.resolved ? '撤销处理' : '标记已处理'}
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border/60 py-20 text-center text-sm text-foreground/50">
          暂无反馈
        </div>
      )}
    </div>
  );
}
