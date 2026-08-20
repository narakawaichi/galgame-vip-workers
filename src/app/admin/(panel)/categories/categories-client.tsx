'use client';

import { FormEvent, useMemo, useState, useTransition } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ImageUploadField } from '@/components/admin/image-upload-field';
import { apiPost, apiDelete, api, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';
import { postTypeZh } from '@/lib/status-zh';

type PostType = 'ARTICLE' | 'GAME' | 'PHOTO';

interface Category {
  id: string;
  slug: string;
  name: string;
  type: PostType;
  description: string | null;
  coverUrl: string | null;
  sort: number;
  postCount: number;
}

export function CategoriesClient({ initial }: { initial: Category[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState<PostType>('GAME');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [sort, setSort] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  // 仅允许勾选 postCount 为 0 的分类，避免选了又删不掉
  const selectableIds = useMemo(
    () => initial.filter((c) => c.postCount === 0).map((c) => c.id),
    [initial],
  );
  const sel = useBulkSelection(selectableIds);
  const [bulkBusy, startBulk] = useTransition();

  async function create(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiPost('/api/admin/categories', {
        slug: slug.trim(),
        name: name.trim(),
        type,
        description: description.trim() || null,
        coverUrl: coverUrl.trim() || null,
        sort,
      });
      toast.success('已创建');
      setName('');
      setSlug('');
      setDescription('');
      setCoverUrl('');
      setSort(0);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '创建失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function update(c: Category) {
    try {
      await api(`/api/admin/categories/${c.id}`, {
        method: 'PATCH',
        body: {
          name: c.name.trim(),
          slug: c.slug.trim(),
          type: c.type,
          description: c.description?.trim() || null,
          coverUrl: c.coverUrl?.trim() || null,
          sort: c.sort,
        },
      });
      toast.success('已保存');
      setEditing(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    }
  }

  async function remove(id: string, count: number) {
    if (count > 0) {
      toast.error('该分类下还有文章，请先转移或清空');
      return;
    }
    if (
      !(await confirm({
        title: '删除该分类？',
        description: '分类删除后不可恢复。仅在该分类下已无文章时才能删除。',
        tone: 'danger',
        confirmText: '删除分类',
      }))
    )
      return;
    try {
      await apiDelete(`/api/admin/categories/${id}`);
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
        title: `删除 ${idsToDelete.length} 个分类？`,
        description: '所选分类需文章数为 0 才会被删除，否则自动跳过。删除后不可恢复。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{ deleted: number; requested: number; skipped: number }>(
          '/api/admin/categories',
          { method: 'DELETE', body: { ids: idsToDelete } },
        );
        if (r.skipped > 0) {
          toast.success(`已删除 ${r.deleted} 个，${r.skipped} 个分类因尚有文章被跳过`);
        } else {
          toast.success(`已删除 ${r.deleted} 个`);
        }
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
        <h1 className="font-display text-2xl font-bold">分类管理</h1>
        <p className="mt-1 text-xs text-foreground/55">
          每个分类绑定一种内容类型（普通文章 / 游戏 / 图片）
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[320px,1fr]">
        <form
          noValidate
          onSubmit={create}
          className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft"
        >
          <h2 className="font-display text-sm font-semibold">新建分类</h2>
          <Input placeholder="名称" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="slug（小写英文）"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <Select value={type} onValueChange={(v) => setType(v as PostType)}>
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ARTICLE">普通文章</SelectItem>
              <SelectItem value="GAME">游戏</SelectItem>
              <SelectItem value="PHOTO">图片</SelectItem>
            </SelectContent>
          </Select>
          <Input
            type="number"
            placeholder="排序权重（越大越靠前）"
            value={sort}
            onChange={(e) => setSort(Number(e.target.value) || 0)}
          />
          <Textarea
            placeholder="描述（可选）"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="resize-none"
          />
          <ImageUploadField
            label="分类背景图"
            hint="作为分类页 hero 背景，建议 1600×900"
            value={coverUrl}
            onChange={setCoverUrl}
            shape="wide"
          />
          <Button type="submit" disabled={submitting} className="w-full">
            <Plus className="mr-1 h-3.5 w-3.5" />
            添加分类
          </Button>
        </form>

        <div className="space-y-3">
          <BulkActionBar
            count={sel.count}
            allVisible={selectableIds.length}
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
                      disabled={selectableIds.length === 0}
                      aria-label="全选当前页（仅含空分类）"
                    />
                  </th>
                  <th className="px-4 py-2 text-left">名称</th>
                  <th className="px-3 py-2 text-left">slug</th>
                  <th className="px-3 py-2 text-left">类型</th>
                  <th className="px-3 py-2 text-right">文章</th>
                  <th className="px-3 py-2 text-right">排序</th>
                  <th className="px-3 py-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {initial.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-foreground/55">
                      暂无分类
                    </td>
                  </tr>
                ) : (
                  initial.map((c) => {
                    const checked = sel.isSelected(c.id);
                    const canSelect = c.postCount === 0;
                    return (
                      <tr key={c.id} className={checked ? 'bg-primary/[0.04]' : undefined}>
                        <td className="px-3 py-2">
                          {canSelect ? (
                            <RowCheckbox
                              checked={checked}
                              onChange={() => sel.toggle(c.id)}
                              aria-label={`选择「${c.name}」`}
                            />
                          ) : (
                            <span
                              className="text-[10px] text-foreground/30"
                              title="该分类下还有文章"
                            >
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 font-medium">
                          <div className="flex items-center gap-2">
                            {c.coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={c.coverUrl}
                                alt=""
                                className="h-8 w-12 rounded object-cover ring-1 ring-border/50"
                              />
                            ) : (
                              <div className="h-8 w-12 rounded bg-foreground/[0.05]" />
                            )}
                            {c.name}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-foreground/55">/{c.slug}</td>
                        <td className="px-3 py-2 text-xs">{postTypeZh(c.type)}</td>
                        <td className="px-3 py-2 text-right text-xs">{c.postCount}</td>
                        <td className="px-3 py-2 text-right text-xs">{c.sort}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setEditing({ ...c })}
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                            >
                              <Pencil className="h-3 w-3" />
                              编辑
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(c.id, c.postCount)}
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

      {editing && (
        <EditDialog
          value={editing}
          onChange={setEditing}
          onSave={() => update(editing)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function EditDialog({
  value,
  onChange,
  onSave,
  onClose,
}: {
  value: Category;
  onChange: (c: Category) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-foreground/60 p-4 animate-in fade-in-0"
      data-state="open"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border/60 bg-card p-5 shadow-card-float animate-in fade-in-0 zoom-in-95"
        data-state="open"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold">编辑分类</h3>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-foreground/55 hover:bg-foreground/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 space-y-3">
          <Input
            placeholder="名称"
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
          <Input
            placeholder="slug"
            value={value.slug}
            onChange={(e) => onChange({ ...value, slug: e.target.value })}
          />
          <Select
            value={value.type}
            onValueChange={(v) => onChange({ ...value, type: v as PostType })}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ARTICLE">普通文章</SelectItem>
              <SelectItem value="GAME">游戏</SelectItem>
              <SelectItem value="PHOTO">图片</SelectItem>
            </SelectContent>
          </Select>
          <Input
            type="number"
            placeholder="排序权重"
            value={value.sort}
            onChange={(e) => onChange({ ...value, sort: Number(e.target.value) || 0 })}
          />
          <Textarea
            placeholder="描述"
            value={value.description ?? ''}
            onChange={(e) => onChange({ ...value, description: e.target.value })}
            rows={3}
            className="resize-none"
          />
          <ImageUploadField
            label="分类背景图"
            hint="作为分类页 hero 背景，建议 1600×900"
            value={value.coverUrl ?? ''}
            onChange={(v) => onChange({ ...value, coverUrl: v || null })}
            shape="wide"
          />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={onSave}>保存</Button>
        </div>
      </div>
    </div>
  );
}
