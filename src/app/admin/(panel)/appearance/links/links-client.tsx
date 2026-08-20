'use client';

import { FormEvent, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ExternalLink, Link2, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError, api, apiDelete, apiPatch, apiPost } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';
import type { FriendLinkCategory } from '@/lib/friend-links-repository';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type FriendStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface FriendLink {
  id: string;
  name: string;
  url: string;
  logoUrl: string | null;
  description: string | null;
  category: string;
  email: string | null;
  status: FriendStatus;
  sort: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
}

const STATUS_LABEL: Record<FriendStatus | 'ALL', string> = {
  ALL: '全部',
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已拒绝',
};

const EMPTY_FORM = {
  name: '',
  url: '',
  logoUrl: '',
  description: '',
  category: '友情链接',
  email: '',
  status: 'APPROVED' as FriendStatus,
  sort: 0,
  remark: '',
};

const EMPTY_CATEGORY_FORM = {
  name: '',
  description: '',
  sort: 0,
};

export function LinksClient({
  initial,
  initialCategories = [],
}: {
  initial: FriendLink[];
  initialCategories?: FriendLinkCategory[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<FriendStatus | 'ALL'>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FriendLink | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [fetchingTdk, setFetchingTdk] = useState(false);
  const [bulkBusy, startBulk] = useTransition();
  const [categories, setCategories] = useState<FriendLinkCategory[]>(initialCategories);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryEditing, setCategoryEditing] = useState<FriendLinkCategory | null>(null);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY_FORM);
  const [categorySaving, setCategorySaving] = useState(false);

  const filtered = useMemo(
    () => (filter === 'ALL' ? initial : initial.filter((link) => link.status === filter)),
    [filter, initial],
  );
  const ids = useMemo(() => filtered.map((link) => link.id), [filtered]);
  const selection = useBulkSelection(ids);
  const categoryOptions = useMemo(() => {
    const map = new Map(categories.map((category) => [category.name, category]));
    for (const link of initial) {
      if (!map.has(link.category)) {
        map.set(link.category, {
          id: `legacy-${link.category}`,
          name: link.category,
          description: null,
          sort: 0,
          createdAt: '',
          updatedAt: '',
        });
      }
    }
    return [...map.values()];
  }, [categories, initial]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEdit(link: FriendLink) {
    setEditing(link);
    setForm({
      name: link.name,
      url: link.url,
      logoUrl: link.logoUrl ?? '',
      description: link.description ?? '',
      category: link.category,
      email: link.email ?? '',
      status: link.status,
      sort: link.sort,
      remark: link.remark ?? '',
    });
    setFormOpen(true);
  }

  function patchForm(patch: Partial<typeof EMPTY_FORM>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function openCategoryCreate() {
    setCategoryEditing(null);
    setCategoryForm(EMPTY_CATEGORY_FORM);
    setCategoryOpen(true);
  }

  function openCategoryEdit(category: FriendLinkCategory) {
    setCategoryEditing(category);
    setCategoryForm({
      name: category.name,
      description: category.description ?? '',
      sort: category.sort,
    });
    setCategoryOpen(true);
  }

  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    const name = categoryForm.name.trim();
    if (!name) {
      toast.error('请输入分类名称');
      return;
    }
    setCategorySaving(true);
    try {
      const body = {
        name,
        description: categoryForm.description.trim() || null,
        sort: categoryForm.sort,
      };
      const saved = categoryEditing
        ? await api<FriendLinkCategory>(`/api/admin/links/categories/${categoryEditing.id}`, {
            method: 'PATCH',
            body,
          })
        : await api<FriendLinkCategory>('/api/admin/links/categories', {
            method: 'POST',
            body,
          });
      if (!saved) throw new Error('分类保存失败');
      setCategories((current) => {
        const next = current.filter((item) => item.id !== saved.id);
        return [...next, saved].sort((a, b) => b.sort - a.sort || a.name.localeCompare(b.name));
      });
      setCategoryOpen(false);
      toast.success(categoryEditing ? '分类已保存' : '分类已创建');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '分类保存失败');
    } finally {
      setCategorySaving(false);
    }
  }

  async function removeCategory(category: FriendLinkCategory) {
    if (category.id === 'default-friend-links') {
      toast.error('默认分类不能删除');
      return;
    }
    const accepted = await confirm({
      title: `删除「${category.name}」？`,
      description: '该分类下的友情链接会自动归入默认分类。',
      tone: 'danger',
      confirmText: '删除分类',
    });
    if (!accepted) return;
    try {
      await api('/api/admin/links/categories', { method: 'DELETE', body: { id: category.id } });
      setCategories((current) => current.filter((item) => item.id !== category.id));
      toast.success('分类已删除');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '分类删除失败');
    }
  }

  async function fetchTdk() {
    if (!form.url.trim()) {
      toast.error('请先填写站点 URL');
      return;
    }
    setFetchingTdk(true);
    try {
      const result = await api<{
        name: string;
        description: string | null;
        logoUrl: string | null;
      }>('/api/admin/links/fetch-tdk', { method: 'POST', body: { url: form.url.trim() } });
      setForm((current) => ({
        ...current,
        name: current.name || result.name,
        description: current.description || result.description || '',
        logoUrl: current.logoUrl || result.logoUrl || '',
      }));
      toast.success('已抓取站点信息');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '抓取失败');
    } finally {
      setFetchingTdk(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const body = {
      ...form,
      logoUrl: form.logoUrl.trim() || null,
      description: form.description.trim() || null,
      email: form.email.trim() || null,
      remark: form.remark.trim() || null,
      category: form.category.trim() || '友情链接',
      name: form.name.trim(),
      url: form.url.trim(),
    };
    try {
      if (editing) await apiPatch(`/api/admin/links/${editing.id}`, body);
      else await apiPost('/api/admin/links', body);
      toast.success(editing ? '友链已保存' : '友链已添加');
      setFormOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(link: FriendLink, status: FriendStatus) {
    try {
      await apiPatch(`/api/admin/links/${link.id}`, { status });
      toast.success(status === 'APPROVED' ? '已通过审核' : '状态已更新');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '更新失败');
    }
  }

  async function remove(id: string) {
    const accepted = await confirm({
      title: '删除该友情链接？',
      description: '删除后不可恢复，前台将不再展示。',
      tone: 'danger',
      confirmText: '删除',
    });
    if (!accepted) return;
    try {
      await apiDelete(`/api/admin/links/${id}`);
      toast.success('已删除');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '删除失败');
    }
  }

  function removeSelected() {
    const selected = selection.selectedIds;
    if (selected.length === 0) return;
    startBulk(async () => {
      const accepted = await confirm({
        title: `删除 ${selected.length} 个友情链接？`,
        description: '删除后不可恢复。',
        tone: 'danger',
        confirmText: '全部删除',
      });
      if (!accepted) return;
      try {
        const result = await api<{ deleted: number }>('/api/admin/links', {
          method: 'DELETE',
          body: { ids: selected },
        });
        toast.success(`已删除 ${result.deleted} 个`);
        selection.clear();
        router.refresh();
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : '批量删除失败');
      }
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">友情链接</h1>
          <p className="mt-1 text-xs text-foreground/55">管理前台展示的合作站点与友链分类。</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={openCategoryCreate}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            管理分类
          </Button>
          <Button onClick={openCreate}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            添加友链
          </Button>
        </div>
      </header>

      <section className="flex flex-wrap items-center gap-2 border-b border-border/55 pb-4">
        <span className="mr-1 text-xs font-medium text-foreground/55">友情链接分类</span>
        {categoryOptions.map((category) => (
          <div
            key={category.id}
            className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card px-2.5 py-1 text-xs text-foreground/70"
          >
            <span>{category.name}</span>
            {!category.id.startsWith('legacy-') && (
              <button
                type="button"
                className="ml-0.5 text-foreground/45 transition-colors hover:text-primary"
                onClick={() => openCategoryEdit(category)}
                aria-label={`编辑 ${category.name}`}
                title="编辑分类"
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
            {category.id !== 'default-friend-links' && !category.id.startsWith('legacy-') && (
              <button
                type="button"
                className="text-foreground/35 transition-colors hover:text-destructive"
                onClick={() => removeCategory(category)}
                aria-label={`删除 ${category.name}`}
                title="删除分类"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-1">
        {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-full px-3 py-1.5 text-xs transition-colors ${
              filter === status
                ? 'bg-primary text-primary-foreground'
                : 'border border-border/60 text-foreground/65 hover:bg-foreground/5'
            }`}
          >
            {STATUS_LABEL[status]}
            {status !== 'ALL' && (
              <span className="ml-1 opacity-70">
                {initial.filter((x) => x.status === status).length}
              </span>
            )}
          </button>
        ))}
      </div>

      <BulkActionBar
        count={selection.count}
        allVisible={ids.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clear}
        primaryAction={{
          label: `删除所选 (${selection.count})`,
          onClick: removeSelected,
          tone: 'danger',
          busy: bulkBusy,
        }}
      />

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border/60 bg-muted/35 text-left text-xs text-foreground/55">
              <tr>
                <th className="w-10 px-3 py-3">
                  <RowCheckbox
                    checked={selection.allSelected}
                    indeterminate={selection.someSelected}
                    onChange={selection.toggleAll}
                    disabled={ids.length === 0}
                    aria-label="全选"
                  />
                </th>
                <th className="px-3 py-3">站点</th>
                <th className="px-3 py-3">分类</th>
                <th className="px-3 py-3">状态</th>
                <th className="px-3 py-3 text-right">排序</th>
                <th className="px-3 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-xs text-foreground/50">
                    暂无友情链接
                  </td>
                </tr>
              ) : (
                filtered.map((link) => {
                  const selected = selection.isSelected(link.id);
                  return (
                    <tr key={link.id} className={selected ? 'bg-primary/[0.04]' : undefined}>
                      <td className="px-3 py-3">
                        <RowCheckbox
                          checked={selected}
                          onChange={() => selection.toggle(link.id)}
                          aria-label={`选择「${link.name}」`}
                        />
                      </td>
                      <td className="max-w-[380px] px-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {link.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={link.logoUrl}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-border/50"
                            />
                          ) : (
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                              <Link2 className="h-4 w-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener nofollow"
                              className="flex items-center gap-1 truncate font-medium hover:text-primary"
                            >
                              <span className="truncate">{link.name}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 text-foreground/35" />
                            </a>
                            <p className="truncate text-[11px] text-foreground/45">{link.url}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-foreground/65">
                        {link.category || '友情链接'}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2 py-1 text-[11px] ${
                            link.status === 'APPROVED'
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : link.status === 'PENDING'
                                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                : 'bg-foreground/8 text-foreground/55'
                          }`}
                        >
                          {STATUS_LABEL[link.status]}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-xs text-foreground/60">
                        {link.sort}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {link.status !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => setStatus(link, 'APPROVED')}
                              className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:underline dark:text-emerald-300"
                              title="通过"
                            >
                              <Check className="h-3 w-3" />
                              通过
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(link)}
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            <Pencil className="h-3 w-3" />
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(link.id)}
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

      <Dialog open={formOpen} onOpenChange={(open) => !saving && setFormOpen(open)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑友情链接' : '添加友情链接'}</DialogTitle>
            <DialogDescription>
              填写站点信息，已通过的链接会显示在前台友情链接页和页脚。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label>站点名称</Label>
                <Input
                  value={form.name}
                  onChange={(e) => patchForm({ name: e.target.value })}
                  placeholder="例如：某某资源站"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>站点 URL</Label>
                <div className="flex gap-2">
                  <Input
                    value={form.url}
                    onChange={(e) => patchForm({ url: e.target.value })}
                    placeholder="https://example.com"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={fetchTdk}
                    disabled={fetchingTdk || !form.url.trim()}
                  >
                    <Wand2 className="mr-1 h-3.5 w-3.5" />
                    {fetchingTdk ? '抓取中...' : '抓取 TDK'}
                  </Button>
                </div>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Logo URL（可选）</Label>
                <Input
                  value={form.logoUrl}
                  onChange={(e) => patchForm({ logoUrl: e.target.value })}
                  placeholder="https://example.com/logo.png 或 /media/..."
                />
              </div>
              <div className="space-y-1">
                <Label>分类</Label>
                <Select value={form.category} onValueChange={(category) => patchForm({ category })}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择分类" />
                  </SelectTrigger>
                  <SelectContent>
                    {categoryOptions.map((category) => (
                      <SelectItem key={category.id} value={category.name}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>排序权重</Label>
                <Input
                  type="number"
                  min={0}
                  max={9999}
                  value={form.sort}
                  onChange={(e) => patchForm({ sort: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>站点简介（可选）</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => patchForm({ description: e.target.value })}
                  rows={3}
                  className="resize-none"
                />
              </div>
              <div className="space-y-1">
                <Label>联系邮箱（可选）</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => patchForm({ email: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>状态</Label>
                <select
                  value={form.status}
                  onChange={(e) => patchForm({ status: e.target.value as FriendStatus })}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="PENDING">待审核</option>
                  <option value="APPROVED">已通过</option>
                  <option value="REJECTED">已拒绝</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>备注</Label>
                <Textarea
                  value={form.remark}
                  onChange={(e) => patchForm({ remark: e.target.value })}
                  rows={2}
                  className="resize-none"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={categoryOpen} onOpenChange={(open) => !categorySaving && setCategoryOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{categoryEditing ? '编辑友情链接分类' : '新建友情链接分类'}</DialogTitle>
            <DialogDescription>
              申请表和前台筛选会使用这里设置的分类。默认“友情链接”分类不能删除。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveCategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="friend-category-name">分类名称</Label>
              <Input
                id="friend-category-name"
                value={categoryForm.name}
                onChange={(event) =>
                  setCategoryForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder="例如：合作站点"
                maxLength={100}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="friend-category-description">分类说明（可选）</Label>
              <Textarea
                id="friend-category-description"
                value={categoryForm.description}
                onChange={(event) =>
                  setCategoryForm((current) => ({ ...current, description: event.target.value }))
                }
                rows={2}
                maxLength={500}
                className="resize-none"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="friend-category-sort">排序权重</Label>
              <Input
                id="friend-category-sort"
                type="number"
                min={0}
                max={9999}
                value={categoryForm.sort}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    sort: Number(event.target.value) || 0,
                  }))
                }
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCategoryOpen(false)}
                disabled={categorySaving}
              >
                取消
              </Button>
              <Button type="submit" disabled={categorySaving}>
                {categorySaving ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
