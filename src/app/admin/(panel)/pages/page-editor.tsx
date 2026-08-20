'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import slugify from 'slugify';
import { Save, Trash2, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RichEditor } from '@/components/admin/rich-editor';
import { FloatingSaveBar } from '@/components/admin/floating-save-bar';
import { apiPost, apiPatch, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { pageUrl } from '@/lib/url';

type PageStatus = 'DRAFT' | 'PUBLISHED' | 'PRIVATE' | 'TRASH';

export interface PageDraft {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  coverUrl: string;
  seoTitle: string;
  seoDesc: string;
  seoKeywords: string;
  status: PageStatus;
}

export const EMPTY_PAGE: PageDraft = {
  title: '',
  slug: '',
  excerpt: '',
  contentHtml: '',
  coverUrl: '',
  seoTitle: '',
  seoDesc: '',
  seoKeywords: '',
  status: 'DRAFT',
};

interface MediaUploadResponse {
  ok?: boolean;
  data?: { url?: string };
  error?: { message?: string };
}

interface Props {
  mode: 'create' | 'edit';
  initial: PageDraft;
}

export function PageEditor({ mode, initial }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<PageDraft>(initial);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [autoSlug, setAutoSlug] = useState(mode === 'create');

  function patch<K extends keyof PageDraft>(key: K, val: PageDraft[K]) {
    setDraft((d) => ({ ...d, [key]: val }));
  }

  function onTitleChange(v: string) {
    patch('title', v);
    if (autoSlug) {
      const s = slugify(v, { lower: true, strict: true, locale: 'zh' });
      patch('slug', s.slice(0, 80));
    }
  }

  async function uploadImage(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
    const data = (await res.json()) as MediaUploadResponse;
    if (!res.ok || !data.ok || !data.data?.url) {
      throw new Error(data.error?.message ?? '上传失败');
    }
    return data.data.url;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: draft.title,
        slug: draft.slug,
        excerpt: draft.excerpt || null,
        contentHtml: draft.contentHtml,
        coverUrl: draft.coverUrl || null,
        seoTitle: draft.seoTitle || null,
        seoDesc: draft.seoDesc || null,
        seoKeywords: draft.seoKeywords || null,
        status: draft.status,
      };
      if (mode === 'create') {
        const created = await apiPost<{ id: string }>('/api/admin/pages', payload);
        toast.success('已创建');
        router.replace(`/admin/pages/${created.id}/edit`);
        router.refresh();
      } else {
        await apiPatch(`/api/admin/pages/${draft.id}`, payload);
        toast.success('已保存');
        router.refresh();
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!draft.id) return;
    if (
      !(await confirm({
        title: '删除该页面？',
        description: `「${draft.title || '未命名'}」将被永久删除，不可恢复。`,
        tone: 'danger',
        confirmText: '删除页面',
      }))
    )
      return;
    setDeleting(true);
    try {
      await apiDelete(`/api/admin/pages/${draft.id}`);
      toast.success('已删除');
      router.replace('/admin/pages');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {mode === 'create' ? '新建页面' : '编辑页面'}
          </h1>
          <p className="mt-1 text-xs text-foreground/55">
            URL：<code>/page/{draft.slug || 'slug'}</code>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'edit' && draft.status === 'PUBLISHED' && (
            <a
              href={pageUrl(draft.slug)}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card px-3 py-1.5 text-xs text-foreground/75 hover:bg-foreground/5"
            >
              <Eye className="h-3.5 w-3.5" />
              预览
            </a>
          )}
          {mode === 'edit' && (
            <Button
              type="button"
              variant="ghost"
              onClick={remove}
              disabled={deleting}
              className="text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              删除
            </Button>
          )}
          <Button type="submit" disabled={saving}>
            <Save className="mr-1 h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存'}
          </Button>
          <FloatingSaveBar submitting={saving} />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr,320px]">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs">标题</Label>
            <Input
              value={draft.title}
              onChange={(e) => onTitleChange(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center justify-between text-xs">
              <span>slug（URL 标识）</span>
              <label className="inline-flex items-center gap-1 text-[10px] text-foreground/55">
                <input
                  type="checkbox"
                  checked={autoSlug}
                  onChange={(e) => setAutoSlug(e.target.checked)}
                />
                自动生成
              </label>
            </Label>
            <Input
              value={draft.slug}
              onChange={(e) => {
                patch('slug', e.target.value);
                setAutoSlug(false);
              }}
              maxLength={120}
              placeholder="例如 about、contact、friends"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">摘要</Label>
            <Textarea
              value={draft.excerpt}
              onChange={(e) => patch('excerpt', e.target.value)}
              rows={2}
              maxLength={2000}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">封面图 URL（可选）</Label>
            <Input
              value={draft.coverUrl}
              onChange={(e) => patch('coverUrl', e.target.value)}
              maxLength={1024}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">正文</Label>
            <RichEditor
              value={draft.contentHtml}
              onChange={(v) => patch('contentHtml', v)}
              uploadImage={uploadImage}
            />
          </div>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <h3 className="font-display text-sm font-semibold">发布设置</h3>
            <div className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">状态</Label>
                <Select
                  value={draft.status}
                  onValueChange={(v) => patch('status', v as PageStatus)}
                >
                  <SelectTrigger className="h-9 w-full rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRAFT">草稿</SelectItem>
                    <SelectItem value="PUBLISHED">已发布</SelectItem>
                    <SelectItem value="PRIVATE">私密</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>
          <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <h3 className="font-display text-sm font-semibold">SEO</h3>
            <div className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">SEO 标题</Label>
                <Input
                  value={draft.seoTitle}
                  onChange={(e) => patch('seoTitle', e.target.value)}
                  maxLength={200}
                  placeholder="留空则使用页面标题"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">SEO 描述</Label>
                <Textarea
                  value={draft.seoDesc}
                  onChange={(e) => patch('seoDesc', e.target.value)}
                  rows={2}
                  maxLength={500}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">SEO 关键词（逗号分隔）</Label>
                <Input
                  value={draft.seoKeywords}
                  onChange={(e) => patch('seoKeywords', e.target.value)}
                  maxLength={500}
                />
              </div>
            </div>
          </section>
        </aside>
      </div>
    </form>
  );
}
