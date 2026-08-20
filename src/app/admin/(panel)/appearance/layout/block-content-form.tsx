'use client';

import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { ImageUploadField } from '@/components/admin/image-upload-field';
import { isValidLinkHref, URL_HINT } from '@/lib/layout/url';
import { cn } from '@/lib/utils';
import type {
  AnnouncementVariant,
  BlockConfigByType,
  CtaButton,
  HeroConfig,
  LayoutBlockDTO,
  LayoutBlockType,
  SlideItem,
} from '@/lib/layout/types';

interface CategoryOpt {
  slug: string;
  name: string;
  type: 'ARTICLE' | 'GAME' | 'PHOTO';
}

interface Props {
  draft: LayoutBlockDTO;
  categories: CategoryOpt[];
  onPatch: (patch: Partial<BlockConfigByType[LayoutBlockType]>) => void;
}

function postTypeLabel(type: CategoryOpt['type']) {
  if (type === 'ARTICLE') return '普通文章';
  return type === 'GAME' ? '游戏' : '图片';
}

/**
 * 字段编辑表单 — 根据 draft.type 分发到对应分支
 *
 * 每个分支只读写 config.* 字段；样式不在这里。
 * onPatch 接受局部 patch（与 draft.config shallow merge）。
 */
export function BlockContentForm({ draft, categories, onPatch }: Props) {
  const cfg = draft.config;
  const wrap = (p: unknown) => onPatch(p as Partial<BlockConfigByType[LayoutBlockType]>);

  switch (draft.type) {
    case 'HERO':
      return <HeroFields config={cfg as BlockConfigByType['HERO']} onPatch={wrap} />;
    case 'CATEGORY_SHOWCASE':
      return (
        <CategoryShowcaseFields
          config={cfg as BlockConfigByType['CATEGORY_SHOWCASE']}
          categories={categories}
          onPatch={wrap}
        />
      );
    case 'RECENT_POSTS':
      return (
        <RecentPostsFields
          config={cfg as BlockConfigByType['RECENT_POSTS']}
          categories={categories}
          onPatch={wrap}
        />
      );
    case 'ANNOUNCEMENT':
      return (
        <AnnouncementFields config={cfg as BlockConfigByType['ANNOUNCEMENT']} onPatch={wrap} />
      );
    case 'SLIDESHOW':
      return <SlideshowFields config={cfg as BlockConfigByType['SLIDESHOW']} onPatch={wrap} />;
    case 'CTA':
      return <CtaFields config={cfg as BlockConfigByType['CTA']} onPatch={wrap} />;
    case 'CUSTOM_HTML':
      return (
        <SimpleHtmlFields
          html={(cfg as BlockConfigByType['CUSTOM_HTML']).html}
          onPatch={(html) => wrap({ html })}
          hint="自定义 HTML；script/iframe/style 等会被剔除，但保留 img/table/video/figure 等。"
        />
      );
    default:
      return null;
  }
}

// ────────────────────────────────────────────────
// HERO（居中布局 + 嵌入搜索 + 热门词）
// ────────────────────────────────────────────────

function HeroFields({
  config,
  onPatch,
}: {
  config: HeroConfig;
  onPatch: (p: Partial<HeroConfig>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Field label="Eyebrow（小标签）">
        <Input value={config.eyebrow} onChange={(e) => onPatch({ eyebrow: e.target.value })} />
      </Field>
      <Field label="高度">
        <FormSelect
          value={config.height}
          onValueChange={(value) => onPatch({ height: value as HeroConfig['height'] })}
          triggerClassName="h-9 w-full"
          options={[
            { value: 'normal', label: 'normal（约 520px）' },
            { value: 'tall', label: 'tall（约 640px）' },
          ]}
        />
      </Field>
      <div className="md:col-span-2">
        <Field label="主标题（留空使用站点名）">
          <Input value={config.title} onChange={(e) => onPatch({ title: e.target.value })} />
        </Field>
      </div>
      <div className="md:col-span-2">
        <Field label="副标题（留空使用站点副标题）">
          <Input value={config.subtitle} onChange={(e) => onPatch({ subtitle: e.target.value })} />
        </Field>
      </div>
      <Field label="主题色（覆盖站点主题色，留空跟随站点）">
        <div className="flex gap-2">
          <Input
            value={config.themeColor ?? ''}
            onChange={(e) => onPatch({ themeColor: e.target.value || null })}
            placeholder="#7D66BE"
            maxLength={20}
          />
          <input
            type="color"
            value={config.themeColor ?? '#7D66BE'}
            onChange={(e) => onPatch({ themeColor: e.target.value })}
            className="h-9 w-12 cursor-pointer rounded-xl border border-border"
          />
        </div>
      </Field>
      <div className="md:col-span-2">
        <ImageUploadField
          label="背景图（留空使用「默认背景图」）"
          hint="建议 1600×900 横版"
          value={config.bgUrl ?? ''}
          onChange={(v) => onPatch({ bgUrl: v || null })}
          shape="wide"
        />
      </div>

      <div className="rounded-xl border border-border/40 bg-background/40 p-3 md:col-span-2">
        <Label className="mb-2 block text-xs font-semibold text-foreground/70">
          搜索框 & 热门关键词
        </Label>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <ToggleField
            label="显示嵌入式搜索框"
            checked={config.searchEnabled}
            onChange={(searchEnabled) => onPatch({ searchEnabled })}
          />
          <ToggleField
            label="显示热门关键词"
            checked={config.showHotKeywords}
            onChange={(showHotKeywords) => onPatch({ showHotKeywords })}
          />
          <div className="md:col-span-2">
            <Field label="搜索框占位文案">
              <Input
                value={config.searchPlaceholder}
                onChange={(e) => onPatch({ searchPlaceholder: e.target.value })}
                placeholder="开启精彩探索"
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="热门关键词（用空格或逗号分隔；留空 = 自动按文章数取最热标签）">
              <Input
                value={config.hotKeywords.join(', ')}
                onChange={(e) =>
                  onPatch({
                    hotKeywords: e.target.value
                      .split(/[,，\s]+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 20),
                  })
                }
                placeholder="例如：原神, 最终幻想, 图片"
              />
            </Field>
          </div>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────
// CATEGORY_SHOWCASE
// ────────────────────────────────────────────────

function CategoryShowcaseFields({
  config,
  categories,
  onPatch,
}: {
  config: BlockConfigByType['CATEGORY_SHOWCASE'];
  categories: CategoryOpt[];
  onPatch: (p: Partial<BlockConfigByType['CATEGORY_SHOWCASE']>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <Field label="模式">
          <FormSelect
            value={config.categorySlug ?? ''}
            onValueChange={(value) => onPatch({ categorySlug: value || null })}
            triggerClassName="h-9 w-full"
            options={[
              { value: '', label: '自动 — 按文章数选 Top N 分类，每个分类一段' },
              ...categories.map((c) => ({
                value: c.slug,
                label: `${c.name}（${postTypeLabel(c.type)}）`,
              })),
            ]}
          />
        </Field>
      </div>
      <Field label="自动模式 — 展示几个分类">
        <NumberInput
          value={config.autoCount}
          min={1}
          max={20}
          onChange={(autoCount) => onPatch({ autoCount })}
          disabled={Boolean(config.categorySlug)}
        />
      </Field>
      <Field label="每个分类展示几篇">
        <NumberInput
          value={config.perCategory}
          min={1}
          max={24}
          onChange={(perCategory) => onPatch({ perCategory })}
        />
      </Field>
      <div className="md:col-span-2">
        <Field label="展示样式">
          <FormSelect
            value={config.displayStyle}
            onValueChange={(value) =>
              onPatch({
                displayStyle: value as BlockConfigByType['CATEGORY_SHOWCASE']['displayStyle'],
              })
            }
            triggerClassName="h-9 w-full"
            options={[
              { value: 'masonry', label: '默认样式' },
              { value: 'fixed-card', label: '固定卡片（16:10 网格 · 整齐）' },
              { value: 'list', label: '列表（左图右文 · 紧凑高密度）' },
              { value: 'photo', label: '主图卡片（5 列 · 图片风格）' },
            ]}
          />
        </Field>
      </div>
      <div className="md:col-span-2">
        <ToggleField
          label="显示「查看全部 X 篇」按钮"
          checked={config.showMoreLink}
          onChange={(showMoreLink) => onPatch({ showMoreLink })}
        />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────
// RECENT_POSTS
// ────────────────────────────────────────────────

function RecentPostsFields({
  config,
  categories,
  onPatch,
}: {
  config: BlockConfigByType['RECENT_POSTS'];
  categories: CategoryOpt[];
  onPatch: (p: Partial<BlockConfigByType['RECENT_POSTS']>) => void;
}) {
  const isPaginated = config.pagination !== 'none';
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <Field label="区块标题">
          <Input value={config.title} onChange={(e) => onPatch({ title: e.target.value })} />
        </Field>
      </div>
      <div className="md:col-span-2">
        <Field label="描述（hint）">
          <Input
            value={config.description}
            onChange={(e) => onPatch({ description: e.target.value })}
          />
        </Field>
      </div>
      <Field label="文章类型">
        <FormSelect
          value={config.type}
          onValueChange={(value) =>
            onPatch({ type: value as 'ALL' | 'ARTICLE' | 'GAME' | 'PHOTO' })
          }
          triggerClassName="h-9 w-full"
          options={[
            { value: 'ALL', label: '全部' },
            { value: 'ARTICLE', label: '仅普通文章' },
            { value: 'GAME', label: '仅游戏' },
            { value: 'PHOTO', label: '仅图片' },
          ]}
        />
      </Field>
      <Field label={isPaginated ? '总数量上限' : '展示数量'}>
        <NumberInput
          value={config.limit}
          min={1}
          max={48}
          onChange={(limit) => onPatch({ limit })}
        />
      </Field>
      <Field label="限定分类（留空 = 跨分类）">
        <FormSelect
          value={config.categorySlug ?? ''}
          onValueChange={(value) => onPatch({ categorySlug: value || null })}
          triggerClassName="h-9 w-full"
          options={[
            { value: '', label: '不限' },
            ...categories.map((c) => ({ value: c.slug, label: c.name })),
          ]}
        />
      </Field>
      <Field label="限定标签（slug；留空 = 不限制）">
        <Input
          value={config.tagSlug ?? ''}
          onChange={(e) => onPatch({ tagSlug: e.target.value || null })}
          placeholder="例如 cosplay"
        />
      </Field>
      <div className="rounded-xl border border-border/40 bg-background/40 p-3 md:col-span-2">
        <Label className="mb-2 block text-xs font-semibold text-foreground/70">翻页</Label>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="翻页方式">
            <FormSelect
              value={config.pagination}
              onValueChange={(value) =>
                onPatch({ pagination: value as BlockConfigByType['RECENT_POSTS']['pagination'] })
              }
              triggerClassName="h-9 w-full"
              options={[
                { value: 'none', label: '无翻页（仅展示一组）' },
                { value: 'ajax', label: 'Ajax「加载更多」按钮' },
                { value: 'numeric', label: '数字翻页（1 / 2 / 3 …）' },
              ]}
            />
          </Field>
          <Field label="每页数量（仅 ajax / numeric 模式）">
            <NumberInput
              value={config.pageSize}
              min={1}
              max={48}
              onChange={(pageSize) => onPatch({ pageSize })}
              disabled={!isPaginated}
            />
          </Field>
        </div>
      </div>
      <Field label="「查看全部」目标 URL">
        <Input value={config.moreHref} onChange={(e) => onPatch({ moreHref: e.target.value })} />
      </Field>
      <div>
        <ToggleField
          label="顶部显示「查看全部」按钮"
          checked={config.showMoreLink}
          onChange={(showMoreLink) => onPatch({ showMoreLink })}
        />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────
// ANNOUNCEMENT 公告
// ────────────────────────────────────────────────

function AnnouncementFields({
  config,
  onPatch,
}: {
  config: BlockConfigByType['ANNOUNCEMENT'];
  onPatch: (p: Partial<BlockConfigByType['ANNOUNCEMENT']>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Field label="预设样式">
        <FormSelect
          value={config.variant}
          onValueChange={(value) => onPatch({ variant: value as AnnouncementVariant })}
          triggerClassName="h-9 w-full"
          options={[
            { value: 'info', label: '普通提示（蓝）' },
            { value: 'success', label: '成功（绿）' },
            { value: 'warning', label: '警告（黄）' },
            { value: 'error', label: '错误（红）' },
            { value: 'tip', label: '小贴士（紫）' },
          ]}
        />
      </Field>
      <Field label="自定义图标（lucide 名，留空使用预设）">
        <Input
          value={config.icon ?? ''}
          onChange={(e) => onPatch({ icon: e.target.value || null })}
          placeholder="Bell, Megaphone, Star ..."
        />
      </Field>
      <div className="md:col-span-2">
        <Field label="标题">
          <Input value={config.title} onChange={(e) => onPatch({ title: e.target.value })} />
        </Field>
      </div>
      <div className="md:col-span-2">
        <Label className="mb-1 block text-xs font-semibold text-foreground/70">正文（HTML）</Label>
        <Textarea
          value={config.body}
          onChange={(e) => onPatch({ body: e.target.value })}
          rows={6}
          className="font-mono text-xs"
          spellCheck={false}
        />
        <p className="mt-1 text-[11px] text-foreground/55">
          支持基础 HTML（p / 标题 / 列表 / 链接 / img / 表格），写入时会做 sanitize。
        </p>
      </div>
      <div className="md:col-span-2">
        <ToggleField
          label="允许访客关闭（关闭状态记忆在 localStorage）"
          checked={config.dismissible}
          onChange={(dismissible) => onPatch({ dismissible })}
        />
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────
// SLIDESHOW 幻灯片
// ────────────────────────────────────────────────

function SlideshowFields({
  config,
  onPatch,
}: {
  config: BlockConfigByType['SLIDESHOW'];
  onPatch: (p: Partial<BlockConfigByType['SLIDESHOW']>) => void;
}) {
  function patchSlide(i: number, patch: Partial<SlideItem>) {
    onPatch({ slides: config.slides.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });
  }
  function addSlide() {
    if (config.slides.length >= 20) return;
    onPatch({
      slides: [...config.slides, { imageUrl: '', title: '', subtitle: '', href: null }],
    });
  }
  function removeSlide(i: number) {
    onPatch({ slides: config.slides.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="数据来源">
          <FormSelect
            value={config.source}
            onValueChange={(value) =>
              onPatch({ source: value as BlockConfigByType['SLIDESHOW']['source'] })
            }
            triggerClassName="h-9 w-full"
            options={[
              { value: 'manual', label: '手动配置（自己填图片 / 标题 / 链接）' },
              { value: 'posts', label: '文章源（自动从最新 / 置顶 / 最热文章拉）' },
            ]}
          />
        </Field>
        <Field label="比例">
          <FormSelect
            value={config.aspectRatio}
            onValueChange={(value) =>
              onPatch({
                aspectRatio: value as BlockConfigByType['SLIDESHOW']['aspectRatio'],
              })
            }
            triggerClassName="h-9 w-full"
            options={[
              { value: '21/9', label: '21:9（超宽）' },
              { value: '16/9', label: '16:9' },
              { value: '4/3', label: '4:3' },
              { value: '1/1', label: '1:1（方形）' },
            ]}
          />
        </Field>
        <ToggleField
          label="自动轮播"
          checked={config.autoplay}
          onChange={(autoplay) => onPatch({ autoplay })}
        />
        <Field label={`轮播间隔（毫秒）：${config.intervalMs}`}>
          <input
            type="range"
            min={1500}
            max={10_000}
            step={500}
            value={config.intervalMs}
            onChange={(e) => onPatch({ intervalMs: Number(e.target.value) })}
            disabled={!config.autoplay}
            className="w-full"
          />
        </Field>
      </div>

      {config.source === 'posts' ? (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border/40 bg-background/40 p-3 md:grid-cols-3">
          <Field label="文章源">
            <FormSelect
              value={config.postsFilter}
              onValueChange={(value) =>
                onPatch({ postsFilter: value as BlockConfigByType['SLIDESHOW']['postsFilter'] })
              }
              triggerClassName="h-9 w-full"
              options={[
                { value: 'pinned', label: '置顶 + 最新（推荐）' },
                { value: 'latest', label: '最新发布' },
              ]}
            />
          </Field>
          <Field label="文章类型">
            <FormSelect
              value={config.postsType}
              onValueChange={(value) =>
                onPatch({ postsType: value as BlockConfigByType['SLIDESHOW']['postsType'] })
              }
              triggerClassName="h-9 w-full"
              options={[
                { value: 'ALL', label: '全部' },
                { value: 'ARTICLE', label: '仅普通文章' },
                { value: 'GAME', label: '仅游戏' },
                { value: 'PHOTO', label: '仅图片' },
              ]}
            />
          </Field>
          <Field label="幻灯数量">
            <NumberInput
              value={config.postsLimit}
              min={1}
              max={20}
              onChange={(postsLimit) => onPatch({ postsLimit })}
            />
          </Field>
        </div>
      ) : (
        <div className="rounded-xl border border-border/40 bg-background/40 p-3">
          <div className="mb-2 flex items-center justify-between">
            <Label className="text-xs font-semibold text-foreground/70">
              手动幻灯片（{config.slides.length}/20）
            </Label>
            <button
              type="button"
              onClick={addSlide}
              disabled={config.slides.length >= 20}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/15 disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              新增幻灯
            </button>
          </div>
          {config.slides.length === 0 && (
            <p className="rounded-lg border border-dashed border-border/50 py-3 text-center text-[11px] text-foreground/45">
              点击「新增幻灯」添加图片项
            </p>
          )}
          <ul className="space-y-3">
            {config.slides.map((s, i) => (
              <li key={i} className="rounded-xl border border-border/40 bg-card/60 p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-foreground/65">第 {i + 1} 张</span>
                  <button
                    type="button"
                    onClick={() => removeSlide(i)}
                    className="grid h-7 w-7 place-items-center rounded text-foreground/40 hover:text-destructive"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <ImageUploadField
                  label="图片"
                  value={s.imageUrl}
                  onChange={(v) => patchSlide(i, { imageUrl: v })}
                  shape="wide"
                />
                <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                  <Field label="标题">
                    <Input
                      value={s.title}
                      onChange={(e) => patchSlide(i, { title: e.target.value })}
                    />
                  </Field>
                  <Field label="副标题">
                    <Input
                      value={s.subtitle}
                      onChange={(e) => patchSlide(i, { subtitle: e.target.value })}
                    />
                  </Field>
                  <div className="md:col-span-2">
                    <Field label="点击跳转 URL（留空不可点击）">
                      <Input
                        value={s.href ?? ''}
                        onChange={(e) => patchSlide(i, { href: e.target.value || null })}
                        placeholder="/p/slug 或 https://"
                        className={cn(
                          s.href &&
                            !isValidLinkHref(s.href) &&
                            'border-destructive/60 focus-visible:ring-destructive/40',
                        )}
                        aria-invalid={s.href && !isValidLinkHref(s.href) ? true : undefined}
                      />
                      {s.href && !isValidLinkHref(s.href) && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-destructive">
                          <AlertCircle className="h-3 w-3" />
                          {URL_HINT}
                        </p>
                      )}
                    </Field>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────
// CTA
// ────────────────────────────────────────────────

function CtaFields({
  config,
  onPatch,
}: {
  config: BlockConfigByType['CTA'];
  onPatch: (p: Partial<BlockConfigByType['CTA']>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3">
      <p className="rounded-lg border border-dashed border-border/50 px-3 py-2 text-[11px] text-foreground/55">
        💡 想给这个 CTA 块设背景图？请切到「样式」页签 → 选择「背景类型 = 图片」并上传
      </p>
      <Field label="标题">
        <Input value={config.title} onChange={(e) => onPatch({ title: e.target.value })} />
      </Field>
      <Field label="描述">
        <Textarea
          value={config.description}
          onChange={(e) => onPatch({ description: e.target.value })}
          rows={2}
          className="resize-none"
        />
      </Field>
      <ButtonsField
        buttons={config.buttons}
        onPatch={(buttons) => onPatch({ buttons })}
        maxCount={6}
      />
    </div>
  );
}

// ────────────────────────────────────────────────
// SimpleHtmlFields — CUSTOM_HTML
// ────────────────────────────────────────────────

function SimpleHtmlFields({
  html,
  hint,
  onPatch,
}: {
  html: string;
  hint: string;
  onPatch: (html: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold text-foreground/70">HTML 内容</Label>
      <Textarea
        value={html}
        onChange={(e) => onPatch(e.target.value)}
        rows={14}
        className="font-mono text-xs"
        spellCheck={false}
      />
      <p className="text-[11px] text-foreground/55">{hint}</p>
    </div>
  );
}

// ────────────────────────────────────────────────
// ButtonsField — CTA 复用按钮组编辑
// ────────────────────────────────────────────────

function ButtonsField({
  buttons,
  onPatch,
  maxCount,
}: {
  buttons: CtaButton[];
  onPatch: (buttons: CtaButton[]) => void;
  maxCount: number;
}) {
  function add() {
    if (buttons.length >= maxCount) return;
    onPatch([...buttons, { label: '新按钮', href: '/', primary: false, icon: null }]);
  }
  function update(i: number, patch: Partial<CtaButton>) {
    onPatch(buttons.map((b, idx) => (idx === i ? { ...b, ...patch } : b)));
  }
  function remove(i: number) {
    onPatch(buttons.filter((_, idx) => idx !== i));
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-semibold text-foreground/70">
          按钮组（{buttons.length}/{maxCount}）
        </Label>
        <button
          type="button"
          onClick={add}
          disabled={buttons.length >= maxCount}
          className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/15 disabled:opacity-40"
        >
          <Plus className="h-3 w-3" />
          新增按钮
        </button>
      </div>
      {buttons.length === 0 && (
        <p className="rounded-lg border border-dashed border-border/50 py-3 text-center text-[11px] text-foreground/45">
          点击右上「新增按钮」添加 CTA 链接
        </p>
      )}
      <ul className="space-y-2">
        {buttons.map((b, i) => {
          const hrefInvalid = b.href.length > 0 && !isValidLinkHref(b.href);
          return (
            <li key={i} className="rounded-xl border border-border/40 bg-background/40 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  value={b.label}
                  onChange={(e) => update(i, { label: e.target.value })}
                  placeholder="按钮文字"
                  className="h-8 w-32 text-xs"
                />
                <Input
                  value={b.href}
                  onChange={(e) => update(i, { href: e.target.value })}
                  placeholder="URL 或 /path"
                  className={cn(
                    'h-8 flex-1 text-xs',
                    hrefInvalid && 'border-destructive/60 focus-visible:ring-destructive/40',
                  )}
                  aria-invalid={hrefInvalid || undefined}
                />
                <Input
                  value={b.icon ?? ''}
                  onChange={(e) => update(i, { icon: e.target.value || null })}
                  placeholder="lucide 图标名 (可选)"
                  className="h-8 w-44 text-xs"
                />
                <label className="inline-flex items-center gap-1 text-[11px] text-foreground/65">
                  <input
                    type="checkbox"
                    checked={b.primary}
                    onChange={(e) => update(i, { primary: e.target.checked })}
                  />
                  主按钮
                </label>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="grid h-8 w-8 place-items-center rounded text-foreground/40 hover:text-destructive"
                  title="删除"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {hrefInvalid && (
                <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-destructive">
                  <AlertCircle className="h-3 w-3" />
                  {URL_HINT}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ────────────────────────────────────────────────
// 通用小组件
// ────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-foreground/70">{label}</span>
      {children}
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border/40 bg-background/40 p-2.5">
      <Label className="cursor-pointer text-xs font-medium">{label}</Label>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function NumberInput({
  value,
  min,
  max,
  onChange,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <Input
      type="number"
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) onChange(Math.max(min, Math.min(max, Math.round(v))));
      }}
    />
  );
}
