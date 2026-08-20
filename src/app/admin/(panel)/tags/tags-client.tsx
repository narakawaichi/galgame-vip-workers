'use client';

import { FormEvent, useMemo, useState, useTransition } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import slugify from 'slugify';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ImageUploadField } from '@/components/admin/image-upload-field';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api, apiPost, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';

interface Tag {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  backgroundUrl: string | null;
  postCount: number;
}

export function TagsClient({ initial }: { initial: Tag[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [backgroundUrl, setBackgroundUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<Tag | null>(null);
  const ids = useMemo(() => initial.map((t) => t.id), [initial]);
  const sel = useBulkSelection(ids);
  const [bulkBusy, startBulk] = useTransition();

  async function create(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const finalSlug = slug.trim() || slugify(name, { lower: true, strict: true });
      await apiPost('/api/admin/tags', {
        name: name.trim(),
        slug: finalSlug,
        description: description.trim() || null,
        backgroundUrl: backgroundUrl.trim() || null,
      });
      toast.success('已创建');
      setName('');
      setSlug('');
      setDescription('');
      setBackgroundUrl('');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '创建失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function update(tag: Tag) {
    try {
      await api(`/api/admin/tags/${tag.id}`, {
        method: 'PATCH',
        body: {
          name: tag.name.trim(),
          slug: tag.slug.trim(),
          description: tag.description?.trim() || null,
          backgroundUrl: tag.backgroundUrl?.trim() || null,
        },
      });
      toast.success('已保存');
      setEditing(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    }
  }

  async function remove(id: string) {
    if (
      !(await confirm({
        title: '删除该标签？',
        description: '关联文章将自动解除该标签，文章本身不受影响。',
        tone: 'danger',
        confirmText: '删除标签',
      }))
    )
      return;
    try {
      await apiDelete(`/api/admin/tags/${id}`);
      toast.success('已删除');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败');
    }
  }

  async function removeBulk() {
    const idsToDelete = sel.selectedIds;
    if (idsToDelete.length === 0) return;
    if (
      !(await confirm({
        title: `删除 ${idsToDelete.length} 个标签？`,
        description: '关联文章将自动解除这些标签，文章本身不受影响。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{ deleted: number; requested: number }>('/api/admin/tags', {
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
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold">标签管理</h1>
        <p className="mt-1 text-xs text-foreground/55">管理标签名称、地址、描述和独立背景图</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[320px,1fr]">
        <form
          noValidate
          onSubmit={create}
          className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft"
        >
          <h2 className="font-display text-sm font-semibold">新建标签</h2>
          <Input placeholder="名称" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="slug（可留空自动生成）"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <Textarea
            placeholder="描述（可选）"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="resize-none"
          />
          <ImageUploadField
            label="标签背景图"
            hint="作为标签页 hero 背景，建议 1600×900"
            value={backgroundUrl}
            onChange={setBackgroundUrl}
            shape="wide"
          />
          <Button type="submit" disabled={submitting || !name.trim()} className="w-full">
            <Plus className="mr-1 h-3.5 w-3.5" />
            添加标签
          </Button>
        </form>

        <div className="space-y-3">
          <BulkActionBar
            count={sel.count}
            allVisible={ids.length}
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
                  <th className="w-9 px-3 py-2">
                    <RowCheckbox
                      checked={sel.allSelected}
                      indeterminate={sel.someSelected}
                      onChange={sel.toggleAll}
                      disabled={ids.length === 0}
                      aria-label="全选当前页"
                    />
                  </th>
                  <th className="px-4 py-2 text-left">名称</th>
                  <th className="px-3 py-2 text-left">slug</th>
                  <th className="px-3 py-2 text-right">文章</th>
                  <th className="px-3 py-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {initial.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-foreground/55">
                      暂无标签
                    </td>
                  </tr>
                ) : (
                  initial.map((tag) => {
                    const checked = sel.isSelected(tag.id);
                    return (
                      <tr key={tag.id} className={checked ? 'bg-primary/[0.04]' : undefined}>
                        <td className="px-3 py-2">
                          <RowCheckbox
                            checked={checked}
                            onChange={() => sel.toggle(tag.id)}
                            aria-label={`选择「${tag.name}」`}
                          />
                        </td>
                        <td className="px-4 py-2 font-medium">
                          <div className="flex items-center gap-2">
                            {tag.backgroundUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={tag.backgroundUrl}
                                alt=""
                                className="h-8 w-12 rounded object-cover ring-1 ring-border/50"
                              />
                            ) : (
                              <div className="h-8 w-12 rounded bg-foreground/[0.05]" />
                            )}
                            <span>#{tag.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-foreground/55">/{tag.slug}</td>
                        <td className="px-3 py-2 text-right text-xs">{tag.postCount}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setEditing({ ...tag })}
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                            >
                              <Pencil className="h-3 w-3" />
                              编辑
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(tag.id)}
                              className="inline-flex items-center gap-1 text-xs text-destructive hover:underline"
                            >
                              <Trash2 className="h-3 w-3" />
                              删除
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
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="md" className="max-h-[90vh] overflow-y-auto">
          {editing && (
            <>
              <DialogHeader>
                <DialogTitle>编辑标签</DialogTitle>
                <DialogDescription>修改标签资料和公开页面顶部背景。</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <Input
                  placeholder="名称"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
                <Input
                  placeholder="slug"
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                />
                <Textarea
                  placeholder="描述"
                  value={editing.description ?? ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  rows={3}
                  className="resize-none"
                />
                <ImageUploadField
                  label="标签背景图"
                  hint="作为标签页 hero 背景，建议 1600×900"
                  value={editing.backgroundUrl ?? ''}
                  onChange={(value) => setEditing({ ...editing, backgroundUrl: value || null })}
                  shape="wide"
                />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  取消
                </Button>
                <Button onClick={() => update(editing)}>保存</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
