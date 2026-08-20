'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Save,
  Eye,
  Trash2,
  Plus,
  Download,
  Gamepad2,
  ImageIcon,
  FileText,
  ClipboardPaste,
} from 'lucide-react';
import { toast } from 'sonner';
import slugify from 'slugify';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RichEditor } from './rich-editor';
import { SteamMetaForm } from './steam-meta-form';
import { FloatingSaveBar } from './floating-save-bar';
import { apiPost, apiPatch, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { cn } from '@/lib/utils';
import { parseDownloadShare } from '@/lib/download-parser';

type PostType = 'ARTICLE' | 'GAME' | 'PHOTO';
type PostStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'PRIVATE' | 'TRASH';

/** 下载源类型：与 Prisma DownloadKind 保持一致 */
export type DownloadKind = 'GAME' | 'DLC' | 'MOD' | 'PATCH' | 'OTHER';

interface MediaUploadResponse {
  ok?: boolean;
  data?: { url?: string };
  error?: { message?: string };
}

const DOWNLOAD_KIND_OPTIONS: Array<{ value: DownloadKind; label: string; hint: string }> = [
  { value: 'GAME', label: '游戏本体', hint: '完整安装包 / 整合版' },
  { value: 'DLC', label: 'DLC', hint: '官方扩展、季票、追加内容' },
  { value: 'MOD', label: 'MOD', hint: '玩家社区改造（汉化、增强等）' },
  { value: 'PATCH', label: '补丁', hint: '修复 / 更新 / 破解补丁' },
  { value: 'OTHER', label: '其他', hint: '攻略、工具、原声…' },
];

/** 图片下载专用：只给一个「合集/补充资源」按钮，默认 kind=OTHER */
const PHOTO_DOWNLOAD_KIND_OPTIONS: Array<{ value: DownloadKind; label: string; hint: string }> = [
  { value: 'OTHER', label: '新增资源下载', hint: '网盘分享（百度 / 蓝奏 / 阿里 / 夸克…）' },
];

interface DownloadLink {
  id?: string;
  kind: DownloadKind;
  label: string;
  url: string;
  password: string | null;
  unzipPassword: string | null;
  size: string | null;
  note: string | null;
  sort: number;
}

interface GameMeta {
  steamAppId: number | null;
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  isFree: boolean;
  priceCurrent: string | null;
  priceOriginal: string | null;
  discountPercent: number | null;
  shortDescription: string | null;
  aboutTheGame: string | null;
  pcRequirementsMin: string | null;
  pcRequirementsRec: string | null;
  supportedLangs: string | null;
  genres: string | null;
  categories: string | null;
  screenshots: string | null;
  movies: string | null;
  metacriticScore: number | null;
  metacriticUrl: string | null;
  headerImage: string | null;
  capsuleImage: string | null;
  background: string | null;
  website: string | null;
  rawJson: string | null;
}

interface CategoryOpt {
  id: string;
  name: string;
  type: PostType;
}

interface TagOpt {
  id: string;
  name: string;
}

interface InitialData {
  id?: string;
  numericId?: number;
  type: PostType;
  status: PostStatus;
  /** 已设置的发布时间（ISO 字符串）；SCHEDULED 必填、其它状态可空 */
  publishedAt?: string | null;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  coverUrl: string;
  seoTitle: string;
  seoDesc: string;
  seoKeywords: string;
  allowComment: boolean;
  pinned: boolean;
  nsfw: boolean;
  categoryId: string | null;
  tagIds: string[];
  game: GameMeta | null;
  /** 下载源（GAME / PHOTO 共用，独立于扩展元数据） */
  downloads: DownloadLink[];
}

interface Props {
  mode: 'create' | 'edit';
  initial: InitialData;
  categories: CategoryOpt[];
  tags: TagOpt[];
}

const EMPTY_GAME: GameMeta = {
  steamAppId: null,
  developer: null,
  publisher: null,
  releaseDate: null,
  isFree: false,
  priceCurrent: null,
  priceOriginal: null,
  discountPercent: null,
  shortDescription: null,
  aboutTheGame: null,
  pcRequirementsMin: null,
  pcRequirementsRec: null,
  supportedLangs: null,
  genres: null,
  categories: null,
  screenshots: null,
  movies: null,
  metacriticScore: null,
  metacriticUrl: null,
  headerImage: null,
  capsuleImage: null,
  background: null,
  website: null,
  rawJson: null,
};

export function PostEditor({ mode, initial, categories: initCategories, tags: initTags }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [type, setType] = useState<PostType>(initial.type);
  const [status, setStatus] = useState<PostStatus>(initial.status);
  // 定时发布时间：表单里用 datetime-local 格式 "YYYY-MM-DDTHH:mm"。
  // 初始值从 initial.publishedAt 里推导；如果该文章本来不是定时发布但 publishedAt 是未来时间，也预填。
  const [scheduledAt, setScheduledAt] = useState<string>(() =>
    initial.publishedAt ? toLocalDatetimeInputValue(initial.publishedAt) : '',
  );
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [contentHtml, setContentHtml] = useState(initial.contentHtml);
  const [coverUrl, setCoverUrl] = useState(initial.coverUrl);
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle);
  const [seoDesc, setSeoDesc] = useState(initial.seoDesc);
  const [seoKeywords, setSeoKeywords] = useState(initial.seoKeywords);
  const [allowComment, setAllowComment] = useState(initial.allowComment);
  const [pinned, setPinned] = useState(initial.pinned);
  const [nsfw, setNsfw] = useState(initial.nsfw ?? false);
  const [categoryId, setCategoryId] = useState<string>(initial.categoryId ?? '');
  const [tagIds, setTagIds] = useState<string[]>(initial.tagIds);
  const [game, setGame] = useState<GameMeta>(initial.game ?? EMPTY_GAME);
  // 下载源独立于扩展元数据：GAME / PHOTO 都能挂下载源
  const [downloads, setDownloads] = useState<DownloadLink[]>(initial.downloads ?? []);
  const [submitting, setSubmitting] = useState(false);
  const [showSlug, setShowSlug] = useState(false);
  // 「粘贴解析」内联面板：用户把网盘分享原文整段贴进来，一键识别成多条下载
  const [shareText, setShareText] = useState('');
  const [showShareParser, setShowShareParser] = useState(false);

  // 分类 / 标签 根据创建 API 结果可能扩充
  const [categories, setCategories] = useState<CategoryOpt[]>(initCategories);
  const [tags, setTags] = useState<TagOpt[]>(initTags);
  const [newCatName, setNewCatName] = useState('');
  const [newTagName, setNewTagName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);
  const [creatingTag, setCreatingTag] = useState(false);

  // 切换类型时若当前分类不匹配新类型，清空分类
  useEffect(() => {
    if (categoryId) {
      const c = categories.find((x) => x.id === categoryId);
      if (c && c.type !== type) setCategoryId('');
    }
  }, [type, categoryId, categories]);

  /** 基于标题自动推导 slug；中文会被 slugify 转成拼音等，不行就用时间戳兑底 */
  function autoSlug() {
    const s = slugify(title || '', { lower: true, strict: true, locale: 'zh' });
    if (s) setSlug(s);
    else setSlug(`post-${Date.now().toString(36)}`);
  }

  async function createCategory() {
    const name = newCatName.trim();
    if (!name) return;
    setCreatingCat(true);
    try {
      const slug =
        slugify(name, { lower: true, strict: true, locale: 'zh' }) ||
        `cat-${Date.now().toString(36)}`;
      const created = await apiPost<{ id: string; name: string; type: PostType }>(
        '/api/admin/categories',
        { slug, name, type },
      );
      setCategories((prev) => [
        ...prev,
        { id: created.id, name: created.name, type: created.type },
      ]);
      setCategoryId(created.id);
      setNewCatName('');
      toast.success(`已创建分类 「${created.name}」`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '创建失败');
    } finally {
      setCreatingCat(false);
    }
  }

  async function createTag() {
    const name = newTagName.trim();
    if (!name) return;
    setCreatingTag(true);
    try {
      const slug =
        slugify(name, { lower: true, strict: true, locale: 'zh' }) ||
        `tag-${Date.now().toString(36)}`;
      const created = await apiPost<{ id: string; name: string }>('/api/admin/tags', {
        slug,
        name,
      });
      setTags((prev) => [...prev, { id: created.id, name: created.name }]);
      setTagIds((prev) => [...prev, created.id]);
      setNewTagName('');
      toast.success(`已创建标签 「${created.name}」`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '创建失败');
    } finally {
      setCreatingTag(false);
    }
  }

  async function uploadImage(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
    const json = (await res.json()) as MediaUploadResponse;
    if (!json.ok || !json.data?.url) throw new Error(json.error?.message ?? '上传失败');
    return json.data.url;
  }

  function addDownload(kind: DownloadKind = 'GAME') {
    setDownloads((prev) => [
      ...prev,
      {
        kind,
        label: '',
        url: '',
        password: null,
        unzipPassword: null,
        size: null,
        note: null,
        sort: prev.length,
      },
    ]);
  }

  function selectType(nextType: PostType) {
    setType(nextType);
    // 普通文章是纯博客内容，切换过去时清掉资源型字段，避免误带入下载源。
    if (nextType === 'ARTICLE') {
      setDownloads([]);
      setShareText('');
      setShowShareParser(false);
    }
  }

  function updateDownload(idx: number, patch: Partial<DownloadLink>) {
    setDownloads((prev) => {
      const next = prev.slice();
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  }

  function removeDownload(idx: number) {
    setDownloads((prev) => prev.filter((_, i) => i !== idx));
  }

  /**
   * 从一段网盘分享原文里识别出多条下载并追加到列表。
   * 例：「链接: https://pan.baidu.com/s/xxx?pwd=grty 提取码: grty」会被解析为
   * { url, password: 'grty', label: '百度网盘' }；解压密码留空待填。
   */
  function importFromShareText() {
    const text = shareText.trim();
    if (!text) {
      toast.error('请先把网盘分享原文粘贴到文本框');
      return;
    }
    const parsed = parseDownloadShare(text);
    if (parsed.length === 0) {
      toast.error('未识别到任何网盘链接');
      return;
    }
    // PHOTO 类型默认走 OTHER（合集/补充资源），GAME 默认走 GAME（本体）；如需 DLC/MOD 用户改下拉
    const defaultKind: DownloadKind = type === 'GAME' ? 'GAME' : 'OTHER';
    setDownloads((prev: DownloadLink[]) => {
      // URL 去重：若已存在相同 URL 则跳过
      const existing = new Set(prev.map((d: DownloadLink) => d.url.trim()).filter(Boolean));
      const additions: DownloadLink[] = [];
      for (const p of parsed) {
        if (existing.has(p.url)) continue;
        existing.add(p.url);
        additions.push({
          kind: defaultKind,
          label: p.providerLabel,
          url: p.url,
          password: p.password,
          unzipPassword: null,
          size: null,
          note: null,
          sort: prev.length + additions.length,
        });
      }
      if (additions.length === 0) {
        toast.info('识别到的链接已存在，未重复添加');
        return prev;
      }
      toast.success(`已识别并添加 ${additions.length} 条下载`);
      return [...prev, ...additions];
    });
    setShareText('');
    setShowShareParser(false);
  }

  function toggleTag(id: string) {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(e: FormEvent, asPublished?: boolean) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('请填写标题');
      return;
    }

    // slug 用户不必关心；空时由前端自动生成
    let finalSlug = slug.trim();
    if (!finalSlug) {
      const s = slugify(title, { lower: true, strict: true, locale: 'zh' });
      finalSlug = s || `post-${Date.now().toString(36)}`;
      setSlug(finalSlug);
    }

    const finalStatus = asPublished ? 'PUBLISHED' : status;

    // SCHEDULED 状态必须带未来时间；其它状态上下文不干预 publishedAt（交给后端：PUBLISHED 如为空则后端默认 = now）
    let finalPublishedAt: string | null | undefined = undefined;
    if (finalStatus === 'SCHEDULED') {
      if (!scheduledAt) {
        toast.error('定时发布请选择一个未来的发布时间');
        setSubmitting(false);
        return;
      }
      const ts = new Date(scheduledAt).getTime();
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        toast.error('定时时间必须在未来');
        setSubmitting(false);
        return;
      }
      finalPublishedAt = new Date(ts).toISOString();
    }

    const payload = {
      // The API accepts this immutable discriminator on both create and edit
      // requests, then discards it before persisting. Sending it on edits lets
      // the server materialize PHOTO body images into the lightbox gallery.
      type,
      status: finalStatus,
      title: title.trim(),
      slug: finalSlug,
      excerpt: excerpt.trim() || null,
      contentHtml,
      coverUrl: coverUrl.trim() || null,
      seoTitle: seoTitle.trim() || null,
      seoDesc: seoDesc.trim() || null,
      seoKeywords: seoKeywords.trim() || null,
      allowComment,
      pinned,
      nsfw,
      categoryId: categoryId || null,
      tagIds,
      game: type === 'GAME' ? game : null,
      // downloads 在 Post 根级：GAME / PHOTO 都能挂；服务端据此重建关联表
      downloads,
      ...(finalPublishedAt !== undefined && { publishedAt: finalPublishedAt }),
    };

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const r = await apiPost<{ id: string }>('/api/admin/posts', payload);
        toast.success('已创建');
        router.replace(`/admin/posts/${r.id}/edit`);
        router.refresh();
      } else if (initial.id) {
        await apiPatch<{ id: string }>(`/api/admin/posts/${initial.id}`, payload);
        toast.success('已保存');
        if (asPublished) setStatus('PUBLISHED');
        router.refresh();
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function onDelete() {
    if (!initial.id) return;
    if (
      !(await confirm({
        title: '删除这篇文章？',
        description: `将永久删除「${initial.title || '未命名'}」及其所有关联数据。此操作不可恢复。`,
        tone: 'danger',
        confirmText: '删除',
      }))
    )
      return;
    try {
      await apiDelete<{ id: string }>(`/api/admin/posts/${initial.id}`);
      toast.success('已删除');
      router.replace('/admin/posts');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败');
    }
  }

  const filteredCategories = categories.filter((c) => c.type === type);
  const isPublished = status === 'PUBLISHED';

  const TYPE_OPTIONS: { value: PostType; label: string; Icon: typeof Gamepad2; desc: string }[] = [
    { value: 'ARTICLE', label: '普通文章', Icon: FileText, desc: '独立博客内容 + 富文本排版' },
    { value: 'GAME', label: '游戏', Icon: Gamepad2, desc: 'Steam 元数据 + 多个下载源' },
    { value: 'PHOTO', label: '图片', Icon: ImageIcon, desc: '瀑布流图集，粘贴即上传' },
  ];

  return (
    <form noValidate onSubmit={(e) => submit(e)} className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {mode === 'create' ? '发布新文章' : '编辑文章'}
          </h1>
          <p className="mt-1 text-xs text-foreground/55">
            支持普通文章、游戏与图片；图片会自动抽取正文图片入库。独立页面请用左侧「页面」菜单
          </p>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'edit' && (
            <Link
              href="/admin/posts/new"
              className="tappable inline-flex items-center gap-1 rounded-full border border-border/60 px-3 py-1.5 text-xs hover:bg-foreground/5"
            >
              <Plus className="h-3.5 w-3.5" />
              新文章
            </Link>
          )}
          {mode === 'edit' && initial.numericId && (
            <a
              href={`/${initial.numericId}.html`}
              target="_blank"
              rel="noopener"
              className="tappable inline-flex items-center gap-1 rounded-full border border-border/60 px-3 py-1.5 text-xs hover:bg-foreground/5"
            >
              <Eye className="h-3.5 w-3.5" />
              预览
            </a>
          )}
          {mode === 'edit' && initial.id && (
            <button
              type="button"
              onClick={onDelete}
              className="tappable inline-flex items-center gap-1 rounded-full border border-destructive/30 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除
            </button>
          )}
          <Button
            type={isPublished ? 'submit' : 'button'}
            disabled={submitting}
            onClick={isPublished ? undefined : (e) => submit(e as unknown as FormEvent, true)}
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            {isPublished ? '更新' : '发布'}
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr,320px]">
        <div className="space-y-4">
          {/* 类型切换：三 tab */}
          <div className="rounded-2xl border border-border/60 bg-card p-1.5 shadow-card-soft">
            <div className="grid gap-1 sm:grid-cols-3">
              {TYPE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => selectType(o.value)}
                  className={cn(
                    'flex flex-col items-center justify-center gap-0.5 rounded-xl py-2.5 text-sm transition',
                    type === o.value
                      ? 'bg-primary/10 text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.25)]'
                      : 'text-foreground/60 hover:bg-foreground/5',
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <o.Icon className="h-4 w-4" />
                    {o.label}
                  </span>
                  <span className="text-[10px] text-foreground/45">{o.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 标题 — slug 自动处理，不暴露；高级用户可展开 */}
          <div className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <Input
              placeholder="文章标题"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => !slug.trim() && autoSlug()}
              className="border-none px-0 font-display text-xl font-bold focus-visible:ring-0"
              maxLength={200}
            />
            <div>
              <button
                type="button"
                onClick={() => setShowSlug((v) => !v)}
                className="text-[11px] text-foreground/45 hover:text-primary"
              >
                {showSlug ? '− 收起 slug' : '+ 自定义 URL slug（默认自动）'}
              </button>
              {showSlug && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-foreground/55">slug:</span>
                  <Input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="不填则按标题自动生成"
                    className="h-8 flex-1 text-xs"
                    maxLength={100}
                  />
                  <button
                    type="button"
                    onClick={autoSlug}
                    className="text-[11px] text-primary hover:underline"
                    title="按标题重新生成"
                  >
                    重置
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Steam 数据（仅 GAME）：所有字段已拆分为结构化输入控件 */}
          {type === 'GAME' && (
            <SteamMetaForm
              value={game}
              onChange={(next) => setGame(next)}
              onSteamFill={(filled) => {
                if (filled.title && !title.trim()) setTitle(filled.title);
                if (filled.excerpt && !excerpt.trim()) setExcerpt(filled.excerpt);
                if (filled.coverUrl && !coverUrl.trim()) setCoverUrl(filled.coverUrl);
                // 「关于本作」HTML 直接灌入富文本编辑器；仅在原值为空时回填
                if (filled.contentHtml && !contentHtml.trim()) setContentHtml(filled.contentHtml);
              }}
              onAutoTags={(autoTags) => {
                // 1. 把这些 Tag 合并到选项池里（用户可以在 chip 区看到 / 取消）
                setTags((prev: TagOpt[]) => {
                  const known = new Set(prev.map((t) => t.id));
                  const additions = autoTags
                    .filter((t) => !known.has(t.id))
                    .map((t) => ({ id: t.id, name: t.name }));
                  return additions.length > 0 ? [...prev, ...additions] : prev;
                });
                // 2. 把这些 tag id 追加到当前文章的 tagIds（去重，绝不覆盖手选）
                setTagIds((prev: string[]) => {
                  const set = new Set(prev);
                  for (const t of autoTags) set.add(t.id);
                  return Array.from(set);
                });
              }}
            />
          )}

          {/* 下载源：GAME / PHOTO 两种类型都可挂
              - GAME：游戏本体 / DLC / MOD / 补丁
              - PHOTO：图片合集压缩包（kind 统一用 OTHER） */}
          {type !== 'ARTICLE' && (
            <div className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 font-display text-sm font-semibold">
                  <Download className="h-4 w-4" />
                  下载源（{downloads.length}）
                </h3>
                <div className="flex flex-wrap items-center gap-1">
                  {/* 粘贴解析：把网盘分享原文一次性识别为多条下载，省去手动复制 url + pwd */}
                  <button
                    type="button"
                    onClick={() => setShowShareParser((v) => !v)}
                    title="粘贴网盘分享文本，自动识别 URL / 提取码"
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                      showShareParser
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-background text-foreground/70 hover:border-primary/40 hover:text-primary',
                    )}
                  >
                    <ClipboardPaste className="h-3 w-3" />
                    粘贴解析
                  </button>
                  {(type === 'GAME' ? DOWNLOAD_KIND_OPTIONS : PHOTO_DOWNLOAD_KIND_OPTIONS).map(
                    (opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => addDownload(opt.value)}
                        title={opt.hint}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/15"
                      >
                        <Plus className="h-3 w-3" />
                        {opt.label}
                      </button>
                    ),
                  )}
                </div>
              </div>
              {showShareParser && (
                <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/[0.04] p-2.5">
                  <p className="text-[11px] leading-relaxed text-foreground/65">
                    支持百度 / 迅雷 / 夸克 / 阿里云盘 / 蓝奏 / 天翼 / 115 / MEGA / OneDrive / Google
                    Drive； 会自动从「<code>?pwd=xxxx</code>」「提取码: xxxx」「访问码:
                    xxxx」等位置抽取密码。
                  </p>
                  <Textarea
                    value={shareText}
                    onChange={(e) => setShareText(e.target.value)}
                    placeholder={
                      '把网盘分享原文整段贴在这里，例如：\n\n' +
                      '链接: https://pan.baidu.com/s/1Cmaku5AtzttnJ1v2uyxLbw?pwd=grty 提取码: grty\n' +
                      '链接: https://pan.xunlei.com/s/VOrOsxNIzVfphuCukosxLx22A1?pwd=nx4e'
                    }
                    rows={5}
                    className="text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShareText('');
                        setShowShareParser(false);
                      }}
                      className="rounded-md px-2.5 py-1 text-[11px] text-foreground/60 hover:bg-foreground/5"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={importFromShareText}
                      className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      <Plus className="h-3 w-3" />
                      解析并添加
                    </button>
                  </div>
                </div>
              )}
              {downloads.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border/50 py-3 text-center text-[11px] text-foreground/45">
                  {type === 'GAME'
                    ? '点击右上方按钮新增下载源；支持游戏本体、DLC、MOD、补丁等多种类型'
                    : '点击右上方按钮新增图集下载源；支持网盘合集、压缩包，带提取码与解压密码'}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {downloads.map((d, i) => (
                    <li
                      key={i}
                      className="space-y-1.5 rounded-xl border border-border/40 bg-background/50 p-2.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <Select
                          value={d.kind}
                          onValueChange={(v) => updateDownload(i, { kind: v as DownloadKind })}
                        >
                          <SelectTrigger
                            className="h-8 w-32 rounded-md text-[11px]"
                            aria-label="下载类型"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DOWNLOAD_KIND_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          placeholder="标题（如 百度网盘 v1.0.5 完整版）"
                          value={d.label}
                          onChange={(e) => updateDownload(i, { label: e.target.value })}
                          className="h-8 flex-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeDownload(i)}
                          className="grid h-8 w-8 place-items-center rounded text-foreground/40 hover:text-destructive"
                          title="删除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <Input
                        placeholder="URL https://"
                        value={d.url}
                        onChange={(e) => updateDownload(i, { url: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <div className="grid gap-1.5 sm:grid-cols-3">
                        <Input
                          placeholder="提取码（百度云 4 位）"
                          value={d.password ?? ''}
                          onChange={(e) => updateDownload(i, { password: e.target.value || null })}
                          className="h-8 text-xs"
                        />
                        <Input
                          placeholder="解压密码（zip / rar 密码）"
                          value={d.unzipPassword ?? ''}
                          onChange={(e) =>
                            updateDownload(i, { unzipPassword: e.target.value || null })
                          }
                          className="h-8 text-xs"
                        />
                        <Input
                          placeholder="文件大小（如 12.4 GB）"
                          value={d.size ?? ''}
                          onChange={(e) => updateDownload(i, { size: e.target.value || null })}
                          className="h-8 text-xs"
                        />
                      </div>
                      <Input
                        placeholder="备注（可选，如「需安装 .NET 6」）"
                        value={d.note ?? ''}
                        onChange={(e) => updateDownload(i, { note: e.target.value || null })}
                        className="h-8 text-xs"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 摘要 */}
          <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <Label className="mb-1.5 block text-xs font-semibold text-foreground/65">
              摘要 / Excerpt
            </Label>
            <Textarea
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="留空将自动从正文截取"
              className="resize-none"
            />
          </div>

          {/* 富文本正文 */}
          <RichEditor value={contentHtml} onChange={setContentHtml} uploadImage={uploadImage} />

          {/* SEO */}
          <details className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <summary className="cursor-pointer text-sm font-semibold">SEO 设置</summary>
            <div className="mt-3 space-y-2">
              <Input
                placeholder="SEO 标题（留空则使用文章标题）"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
              />
              <Textarea
                placeholder="SEO 描述"
                value={seoDesc}
                onChange={(e) => setSeoDesc(e.target.value)}
                maxLength={500}
                rows={2}
                className="resize-none"
              />
              <Input
                placeholder="SEO 关键字（逗号分隔）"
                value={seoKeywords}
                onChange={(e) => setSeoKeywords(e.target.value)}
              />
            </div>
          </details>
        </div>

        {/* 右侧栏 */}
        <aside className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <h3 className="font-display text-sm font-semibold">发布设置</h3>
            <div>
              <Label className="text-xs">状态</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as PostStatus)}>
                <SelectTrigger className="mt-1 h-9 w-full rounded-xl text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DRAFT">草稿</SelectItem>
                  <SelectItem value="SCHEDULED">定时发布</SelectItem>
                  <SelectItem value="PUBLISHED">已发布</SelectItem>
                  <SelectItem value="PRIVATE">私密</SelectItem>
                  <SelectItem value="TRASH">回收站</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {status === 'SCHEDULED' && (
              <div>
                <Label className="text-xs">发布时间</Label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  min={toLocalDatetimeInputValue(new Date())}
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2 text-sm"
                />
                <p className="mt-1 text-[10px] text-foreground/45">
                  到点后访客首次访问任何页时会自动翻为「已发布」状态。
                </p>
              </div>
            )}
            <label className="flex items-center justify-between text-xs">
              <span>允许评论</span>
              <Switch checked={allowComment} onCheckedChange={setAllowComment} />
            </label>
            <label className="flex items-center justify-between text-xs">
              <span>置顶</span>
              <Switch checked={pinned} onCheckedChange={setPinned} />
            </label>
            <label className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1">
                NSFW
                <span className="rounded bg-destructive/15 px-1 text-[9px] font-medium text-destructive">
                  18+
                </span>
              </span>
              <Switch checked={nsfw} onCheckedChange={setNsfw} />
            </label>
            {nsfw && (
              <p className="-mt-1 text-[10px] leading-relaxed text-foreground/55">
                前台访客需主动点击「我已成年」后才会去掉蒙板；同意状态以会话为单位记忆。
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <h3 className="font-display text-sm font-semibold">封面图</h3>
            <Input
              placeholder="封面图 URL（留空则取文章首图）"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              maxLength={1024}
            />
            {coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt="封面预览"
                className="aspect-video w-full rounded-xl object-cover"
              />
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <h3 className="font-display text-sm font-semibold">分类</h3>
            <Select
              value={categoryId || 'none'}
              onValueChange={(v) => setCategoryId(v === 'none' ? '' : v)}
            >
              <SelectTrigger className="h-9 w-full rounded-xl text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">未分类</SelectItem>
                {filteredCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* 现场创建分类 */}
            <div className="flex items-center gap-1.5 pt-1">
              <Input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    createCategory();
                  }
                }}
                placeholder="新分类名称"
                className="h-8 text-xs"
                maxLength={60}
              />
              <button
                type="button"
                disabled={!newCatName.trim() || creatingCat}
                onClick={createCategory}
                className="tappable inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 text-[11px] font-medium text-primary hover:bg-primary/15 disabled:opacity-50"
              >
                <Plus className="h-3 w-3" />
                新建
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
            <h3 className="font-display text-sm font-semibold">标签</h3>
            {tags.length === 0 ? (
              <p className="text-xs text-foreground/45">还没有标签，在下面创建一个</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const active = tagIds.includes(t.id);
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => toggleTag(t.id)}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px] transition',
                        active
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border/60 text-foreground/65 hover:border-primary',
                      )}
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>
            )}
            {/* 现场创建标签 */}
            <div className="flex items-center gap-1.5 pt-1">
              <Input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    createTag();
                  }
                }}
                placeholder="新标签名称"
                className="h-8 text-xs"
                maxLength={60}
              />
              <button
                type="button"
                disabled={!newTagName.trim() || creatingTag}
                onClick={createTag}
                className="tappable inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 text-[11px] font-medium text-primary hover:bg-primary/15 disabled:opacity-50"
              >
                <Plus className="h-3 w-3" />
                新建
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* 浮动保存条 + Ctrl/Cmd+S 快捷键：写长文时不用滚回顶部就能保存 */}
      <FloatingSaveBar submitting={submitting} />
    </form>
  );
}

/**
 * 把任意 ISO 字符串 / Date / 时间戳 转成 `<input type="datetime-local">` 接受的本地时间字符串。
 * 标准 datetime-local 不支持时区后缀 — 我们把毫秒时间戳按本地时区拆分后拼成 `YYYY-MM-DDTHH:mm`。
 */
function toLocalDatetimeInputValue(input: string | number | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
