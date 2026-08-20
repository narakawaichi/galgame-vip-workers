'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Bell, Edit3, Plus, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiDelete, apiGet, apiPatch, apiPost, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';

interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  updatedAt?: string;
}

interface NotificationForm {
  title: string;
  body: string;
  link: string;
}

const EMPTY_FORM: NotificationForm = { title: '', body: '', link: '' };

export default function AdminNotificationsPage() {
  const confirm = useConfirm();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationItem | null>(null);
  const [form, setForm] = useState<NotificationForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const result = await apiGet<{ items: NotificationItem[] }>('/api/admin/notifications');
      setItems(result.items ?? []);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '加载通知失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEdit(item: NotificationItem) {
    setEditing(item);
    setForm({ title: item.title, body: item.body ?? '', link: item.link ?? '' });
    setFormOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await apiPatch(`/api/admin/notifications/${editing.id}`, form);
        toast.success('通知已更新');
      } else {
        await apiPost('/api/admin/notifications', form);
        toast.success('通知已发布');
      }
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setEditing(null);
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : editing ? '更新失败' : '发布失败');
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: NotificationItem) {
    const accepted = await confirm({
      title: '删除这条站内通知？',
      description: '删除后前台通知中心会同步移除，且无法恢复。',
      tone: 'danger',
      confirmText: '删除',
    });
    if (!accepted) return;
    try {
      await apiDelete(`/api/admin/notifications/${item.id}`);
      toast.success('通知已删除');
      await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '删除失败');
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
            <Bell className="h-3.5 w-3.5" />
            站内通知
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold">站内通知</h1>
          <p className="mt-1 text-xs text-foreground/55">
            每条通知都会显示在前台通知中心。用户点击单条通知后，该通知只对当前用户标记为已读。
          </p>
        </div>
        <Button type="button" onClick={openCreate}>
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          发布通知
        </Button>
      </header>

      {loading ? (
        <div className="grid gap-3">
          <div className="skel h-24 rounded-2xl" />
          <div className="skel h-24 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-12 text-center text-sm text-foreground/55">
          暂无站内通知，点击右上角发布第一条通知。
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">{item.title}</h2>
                  <p className="mt-1 text-[11px] text-foreground/45">
                    发布于 {new Date(item.createdAt).toLocaleString('zh-CN')}
                    {item.link ? ` · ${item.link}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2.5 py-1.5 text-xs text-foreground/70 transition hover:border-primary/40 hover:text-primary"
                  >
                    <Edit3 className="h-3 w-3" />
                    编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-destructive/25 px-2.5 py-1.5 text-xs text-destructive transition hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3 w-3" />
                    删除
                  </button>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground/75">
                {item.body || '这条通知没有附加内容。'}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !busy && setFormOpen(open)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑站内通知' : '发布站内通知'}</DialogTitle>
            <DialogDescription>
              前台会展示当前后台列表中的全部通知，删除后会同步从前台移除。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">通知标题</span>
              <Input
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="例如：站点维护公告"
                maxLength={200}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">通知内容</span>
              <Textarea
                value={form.body}
                onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
                placeholder="填写用户点击通知后看到的完整内容"
                rows={8}
                maxLength={200000}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">关联链接（可选）</span>
              <Input
                value={form.link}
                onChange={(event) => setForm((prev) => ({ ...prev, link: event.target.value }))}
                placeholder="/3.html 或 https://galgame.vip/..."
              />
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={busy}
              >
                取消
              </Button>
              <Button type="submit" disabled={busy || !form.title.trim() || !form.body.trim()}>
                <Send className="mr-1.5 h-3.5 w-3.5" />
                {busy ? '保存中…' : editing ? '保存修改' : '发布通知'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
