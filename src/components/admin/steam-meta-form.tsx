'use client';

import { useMemo, useState } from 'react';
import {
  Building2,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronUp,
  Disc,
  Film,
  Gamepad2,
  Globe,
  HardDrive,
  Image as ImageIconLucide,
  Languages as LanguagesIcon,
  ListPlus,
  Monitor,
  Plus,
  Star,
  Trash2,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { ApiError, apiPost } from '@/lib/fetcher';
import { cn } from '@/lib/utils';
import {
  type LangRow,
  type MovieRow,
  type ScreenshotRow,
  type SpecKey,
  type SpecRow,
  SPEC_SLOTS,
  parseMovies,
  parsePcReq,
  parseScreenshots,
  parseSupportedLangs,
  parseTagList,
  stringifyMovies,
  stringifyPcReq,
  stringifyScreenshots,
  stringifySupportedLangs,
  stringifyTagList,
} from './steam-meta-helpers';

/**
 * 组件持有的「游戏元数据」状态。字段名 / 含义保持与父组件 PostEditor 完全一致，
 * 字符串类型（HTML / JSON）的字段在内部解析为结构化数组进行编辑，提交前再序列化回去。
 */
export interface SteamGameMeta {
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

/** Steam 抓取自动同步过来的 Tag（中文 genres → 系统 Tag），由 fetch 接口创建 */
export interface AutoTag {
  id: string;
  name: string;
  slug: string;
}

interface Props {
  value: SteamGameMeta;
  onChange: (next: SteamGameMeta) => void;
  /**
   * Steam 一键拉取成功后，回填到父组件的字段：
   *  - title / excerpt / coverUrl：仅在父组件原值为空时回填，避免覆盖手填
   *  - contentHtml：把 about_the_game 写入富文本编辑器，仅在原值为空时回填
   */
  onSteamFill: (filled: {
    title?: string;
    excerpt?: string;
    coverUrl?: string;
    contentHtml?: string;
  }) => void;
  /**
   * Steam genres 自动 upsert 后的 Tag 列表。父组件应：
   *  - 把这些 tag 合并进 tag 选项池（让用户在 chip 里能看见）
   *  - 把 ids 追加进当前文章的 tagIds（去重，不覆盖手选）
   */
  onAutoTags?: (autoTags: AutoTag[]) => void;
}

const KEY_ICON: Record<SpecKey, typeof Monitor> = {
  os: Monitor,
  cpu: HardDrive,
  memory: HardDrive,
  gpu: ImageIconLucide,
  directx: Disc,
  storage: HardDrive,
  network: Globe,
  sound: Globe,
  addl: ListPlus,
};

export function SteamMetaForm({ value, onChange, onSteamFill, onAutoTags }: Props) {
  const [steamId, setSteamId] = useState(value.steamAppId?.toString() ?? '');
  const [steamLoading, setSteamLoading] = useState(false);
  // 整个 Steam 数据卡默认折叠：表单字段繁多，折叠后后台主编辑器更聚焦于标题 / 正文。
  // 已关联 App ID 的文章默认展开（编辑场景），新建文章默认折叠（节省视觉负担）。
  const [collapsed, setCollapsed] = useState(() => !value.steamAppId);

  // 把字符串字段解析为可编辑的结构化数组（每次 props 变更自动同步）
  const screenshots = useMemo(() => parseScreenshots(value.screenshots), [value.screenshots]);
  const movies = useMemo(() => parseMovies(value.movies), [value.movies]);
  const pcReqMin = useMemo(() => parsePcReq(value.pcRequirementsMin), [value.pcRequirementsMin]);
  const pcReqRec = useMemo(() => parsePcReq(value.pcRequirementsRec), [value.pcRequirementsRec]);
  const langs = useMemo(() => parseSupportedLangs(value.supportedLangs), [value.supportedLangs]);
  const genres = useMemo(() => parseTagList(value.genres), [value.genres]);
  const cats = useMemo(() => parseTagList(value.categories), [value.categories]);

  function set(patch: Partial<SteamGameMeta>) {
    onChange({ ...value, ...patch });
  }

  async function fetchSteam() {
    const id = Number(steamId);
    if (!Number.isFinite(id) || id <= 0) {
      toast.error('请输入有效的 Steam App ID');
      return;
    }
    setSteamLoading(true);
    const tid = toast.loading('正在拉取 Steam 数据…');
    try {
      const data = await apiPost<
        {
          title: string | null;
          excerpt: string | null;
          coverUrl: string | null;
          autoTags?: AutoTag[];
        } & SteamGameMeta
      >('/api/admin/steam/fetch', { appId: id });
      // 把「关于本作」HTML 回填到富文本编辑器（contentHtml），不再单独存到 game.aboutTheGame
      onSteamFill({
        title: data.title ?? undefined,
        excerpt: data.excerpt ?? undefined,
        coverUrl: data.coverUrl ?? undefined,
        contentHtml: data.aboutTheGame ?? undefined,
      });
      onChange({
        ...value,
        steamAppId: data.steamAppId ?? id,
        developer: data.developer,
        publisher: data.publisher,
        releaseDate: data.releaseDate,
        // 价格 / 折扣字段已下线：始终设为 null（mapper 同步置空，schema 字段保留兼容旧数据）
        isFree: data.isFree,
        priceCurrent: null,
        priceOriginal: null,
        discountPercent: null,
        shortDescription: data.shortDescription,
        // 不再单独保存 aboutTheGame —— 已并入正文编辑器
        aboutTheGame: null,
        pcRequirementsMin: data.pcRequirementsMin,
        pcRequirementsRec: data.pcRequirementsRec,
        supportedLangs: data.supportedLangs,
        genres: data.genres,
        categories: data.categories,
        screenshots: data.screenshots,
        movies: data.movies,
        metacriticScore: data.metacriticScore,
        metacriticUrl: data.metacriticUrl,
        headerImage: data.headerImage,
        capsuleImage: data.capsuleImage,
        background: data.background,
        website: data.website,
        rawJson: data.rawJson,
      });
      // 把 Steam genres 自动同步过来的 Tag 上抛，让父组件追加到 tagIds 里
      if (data.autoTags && data.autoTags.length > 0 && onAutoTags) {
        onAutoTags(data.autoTags);
      }
      const extra =
        data.autoTags && data.autoTags.length > 0
          ? `（自动同步 ${data.autoTags.length} 个标签）`
          : '';
      toast.success(`已拉取并填充${extra}`, { id: tid });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '抓取失败', { id: tid });
    } finally {
      setSteamLoading(false);
    }
  }

  // 折叠时给一个一句话摘要，方便用户判断是否需要展开
  const summary = (() => {
    const parts: string[] = [];
    if (value.steamAppId) parts.push(`App #${value.steamAppId}`);
    if (value.developer) parts.push(value.developer);
    if (value.releaseDate) parts.push(value.releaseDate);
    if (genres.length > 0) parts.push(`${genres.length} 个类型`);
    return parts.join(' · ') || '尚未填写 / 抓取';
  })();

  return (
    <div className="rounded-2xl border border-fuji-300/40 bg-fuji-50/50 shadow-card-soft dark:bg-fuji-900/20">
      {/* 折叠头：整行可点击切换；右侧显示展开 / 收起箭头 */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        className="group flex w-full items-center gap-2 px-4 py-3 text-left transition hover:bg-fuji-500/5"
      >
        <Gamepad2 className="h-4 w-4 text-fuji-500" />
        <h3 className="font-display text-sm font-semibold">Steam 数据</h3>
        <span className="ml-2 truncate text-[11px] text-foreground/55">{summary}</span>
        <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-foreground/50 group-hover:text-foreground/80">
          {collapsed ? '展开' : '收起'}
          {collapsed ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {!collapsed && (
        <div className="space-y-4 border-t border-fuji-300/40 p-4">
          {/* Steam ID + 一键拉取 */}
          <div className="flex gap-2">
            <Input
              type="number"
              min={1}
              placeholder="Steam App ID（如 730）"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              className="flex-1"
            />
            <Button type="button" disabled={steamLoading || !steamId} onClick={fetchSteam}>
              <Wand2 className="mr-1 h-3.5 w-3.5" />
              {steamLoading ? '抓取中…' : '一键拉取'}
            </Button>
          </div>
          {value.steamAppId && (
            <p className="text-[11px] text-foreground/55">
              当前关联 Steam App ID：<span className="text-foreground">{value.steamAppId}</span>
            </p>
          )}

          {/* ── 基础元数据 ── */}
          <Section icon={<Building2 className="h-3.5 w-3.5" />} title="基础元数据">
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="开发商">
                <Input
                  value={value.developer ?? ''}
                  onChange={(e) => set({ developer: e.target.value || null })}
                  placeholder="开发商名称"
                  className="h-8 text-xs"
                />
              </Field>
              <Field label="发行商">
                <Input
                  value={value.publisher ?? ''}
                  onChange={(e) => set({ publisher: e.target.value || null })}
                  placeholder="发行商名称"
                  className="h-8 text-xs"
                />
              </Field>
              <Field label="发行日期" icon={<CalendarIcon className="h-3 w-3" />}>
                <Input
                  value={value.releaseDate ?? ''}
                  onChange={(e) => set({ releaseDate: e.target.value || null })}
                  placeholder="2024-12-31 或「即将发行」"
                  className="h-8 text-xs"
                />
              </Field>
              <Field label="官方网站" icon={<Globe className="h-3 w-3" />}>
                <Input
                  value={value.website ?? ''}
                  onChange={(e) => set({ website: e.target.value || null })}
                  placeholder="https://"
                  className="h-8 text-xs"
                />
              </Field>
            </div>

            {/* 价格 / 折扣字段已下线：业务不需要展示，且 Steam 区域价格频繁波动维护成本高。
            isFree 仍保留 schema 字段（避免数据破坏），但不再提供编辑入口。 */}

            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Field label="Metacritic 评分（0~100）" icon={<Star className="h-3 w-3" />}>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={value.metacriticScore ?? ''}
                  onChange={(e) =>
                    set({
                      metacriticScore: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="h-8 text-xs"
                />
              </Field>
              <Field label="Metacritic 链接">
                <Input
                  value={value.metacriticUrl ?? ''}
                  onChange={(e) => set({ metacriticUrl: e.target.value || null })}
                  placeholder="https://www.metacritic.com/..."
                  className="h-8 text-xs"
                />
              </Field>
            </div>
          </Section>

          {/* ── 一句话简介 ── */}
          <Section title="简短描述（封面下方一句话）">
            <Textarea
              rows={2}
              value={value.shortDescription ?? ''}
              onChange={(e) => set({ shortDescription: e.target.value || null })}
              maxLength={2000}
              placeholder="2~3 句话推介这款游戏"
              className="resize-none text-xs"
            />
          </Section>

          {/* ── 系统需求 ── */}
          <PcReqEditor
            title="系统需求 · 最低配置"
            rows={pcReqMin}
            onChange={(rows) => set({ pcRequirementsMin: stringifyPcReq(rows) })}
          />
          <PcReqEditor
            title="系统需求 · 推荐配置"
            rows={pcReqRec}
            onChange={(rows) => set({ pcRequirementsRec: stringifyPcReq(rows) })}
          />

          {/* ── 支持语言 ── */}
          <Section icon={<LanguagesIcon className="h-3.5 w-3.5" />} title="支持语言">
            <LangsEditor
              rows={langs}
              onChange={(rows) => set({ supportedLangs: stringifySupportedLangs(rows) })}
            />
          </Section>

          {/* ── 类型 + 分类 ── */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Section title="类型 / Genres（一行一个）">
              <TagsEditor
                items={genres}
                onChange={(items) => set({ genres: stringifyTagList(items) })}
                placeholder="动作 / 冒险 / 角色扮演 …"
              />
            </Section>
            <Section title="分类 / Categories（一行一个）">
              <TagsEditor
                items={cats}
                onChange={(items) => set({ categories: stringifyTagList(items) })}
                placeholder="单人 / 手柄支持 / 云存档 …"
              />
            </Section>
          </div>

          {/* ── 视频 ── */}
          <Section icon={<Film className="h-3.5 w-3.5" />} title="视频（movies）">
            <MoviesEditor
              rows={movies}
              onChange={(rows) => set({ movies: stringifyMovies(rows) })}
            />
          </Section>

          {/* ── 截图 ── */}
          <Section icon={<ImageIconLucide className="h-3.5 w-3.5" />} title="截图（screenshots）">
            <ScreenshotsEditor
              rows={screenshots}
              onChange={(rows) => set({ screenshots: stringifyScreenshots(rows) })}
            />
          </Section>

          {/* ── 商店图片 URL ── */}
          <Section title="商店图片 URL">
            <div className="grid gap-2">
              <Field label="header 图（横版 460×215）">
                <Input
                  value={value.headerImage ?? ''}
                  onChange={(e) => set({ headerImage: e.target.value || null })}
                  placeholder="https://shared.fastly.steamstatic.com/.../header.jpg"
                  className="h-8 text-xs"
                />
              </Field>
              <Field label="capsule 图（横版 467×181 / 616×353）">
                <Input
                  value={value.capsuleImage ?? ''}
                  onChange={(e) => set({ capsuleImage: e.target.value || null })}
                  placeholder="https://shared.fastly.steamstatic.com/.../capsule_616x353.jpg"
                  className="h-8 text-xs"
                />
              </Field>
              <Field label="background（页面 hero 背景）">
                <Input
                  value={value.background ?? ''}
                  onChange={(e) => set({ background: e.target.value || null })}
                  placeholder="https://store.fastly.steamstatic.com/.../page_bg_generated_v6b.jpg"
                  className="h-8 text-xs"
                />
              </Field>
            </div>
          </Section>
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────
// 内部子组件
// ────────────────────────────────────────────────────────

function Section({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border/40 bg-background/50 p-3">
      <h4 className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/65">
        {icon}
        {title}
      </h4>
      {children}
    </div>
  );
}

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label className="mb-1 inline-flex items-center gap-1 text-[10px] text-foreground/55">
        {icon}
        {label}
      </Label>
      {children}
    </div>
  );
}

// ────── PC requirements 编辑器 ──────

function PcReqEditor({
  title,
  rows,
  onChange,
}: {
  title: string;
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
}) {
  function patchRow(i: number, p: Partial<SpecRow>) {
    const next = rows.slice();
    next[i] = { ...next[i], ...p };
    onChange(next);
  }
  return (
    <Section icon={<HardDrive className="h-3.5 w-3.5" />} title={title}>
      <div className="grid gap-2 sm:grid-cols-2">
        {SPEC_SLOTS.map((slot, i) => {
          const row = rows[i] ?? { key: slot.key, label: slot.label, value: '' };
          const Icon = KEY_ICON[slot.key];
          return (
            <div key={slot.key} className="rounded-lg border border-border/40 bg-card/40 p-2">
              <Label className="mb-1 inline-flex items-center gap-1 text-[10px] text-foreground/55">
                <Icon className="h-3 w-3" />
                {slot.label}
              </Label>
              <Input
                value={row.value}
                onChange={(e) => patchRow(i, { value: e.target.value })}
                placeholder={slot.placeholder}
                className="h-8 text-xs"
              />
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ────── 支持语言编辑器 ──────

function LangsEditor({ rows, onChange }: { rows: LangRow[]; onChange: (rows: LangRow[]) => void }) {
  function add() {
    onChange([...rows, { name: '', fullAudio: false }]);
  }
  function patch(i: number, p: Partial<LangRow>) {
    const next = rows.slice();
    next[i] = { ...next[i], ...p };
    onChange(next);
  }
  function remove(i: number) {
    onChange(rows.filter((_, k) => k !== i));
  }
  return (
    <div className="space-y-2">
      {rows.length === 0 && (
        <p className="text-[11px] text-foreground/45">尚未添加，点击下方「新增」补一行</p>
      )}
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-[1fr,auto,auto] items-center gap-2 rounded-lg border border-border/40 bg-card/40 px-2 py-1.5"
        >
          <Input
            value={r.name}
            onChange={(e) => patch(i, { name: e.target.value })}
            placeholder="语言名（如 简体中文 / English）"
            className="h-8 text-xs"
          />
          <label className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-foreground/65">
            <Switch checked={r.fullAudio} onCheckedChange={(c) => patch(i, { fullAudio: c })} />
            <span>完整音频</span>
          </label>
          <button
            type="button"
            onClick={() => remove(i)}
            className="text-foreground/40 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/15"
      >
        <Plus className="h-3 w-3" />
        新增语言
      </button>
    </div>
  );
}

// ────── 标签列表（genres / categories） ──────

function TagsEditor({
  items,
  onChange,
  placeholder,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
}) {
  function add() {
    onChange([...items, '']);
  }
  function patch(i: number, v: string) {
    const next = items.slice();
    next[i] = v;
    onChange(next);
  }
  function remove(i: number) {
    onChange(items.filter((_, k) => k !== i));
  }
  return (
    <div className="space-y-1.5">
      {items.length === 0 && <p className="text-[11px] text-foreground/45">尚无内容</p>}
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-1">
          <Input
            value={it}
            onChange={(e) => patch(i, e.target.value)}
            placeholder={placeholder}
            className="h-8 flex-1 text-xs"
            maxLength={50}
          />
          <button
            type="button"
            onClick={() => remove(i)}
            className="grid h-8 w-8 place-items-center rounded text-foreground/40 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/15"
      >
        <Plus className="h-3 w-3" />
        新增
      </button>
    </div>
  );
}

// ────── 视频列表 ──────

function MoviesEditor({
  rows,
  onChange,
}: {
  rows: MovieRow[];
  onChange: (rows: MovieRow[]) => void;
}) {
  function add() {
    onChange([
      ...rows,
      {
        name: '',
        thumbnail: '',
        webm480: '',
        webmMax: '',
        mp4_480: '',
        mp4Max: '',
        dashAv1: '',
        dashH264: '',
        hlsH264: '',
      },
    ]);
  }
  function patch(i: number, p: Partial<MovieRow>) {
    const next = rows.slice();
    next[i] = { ...next[i], ...p };
    onChange(next);
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }
  function remove(i: number) {
    onChange(rows.filter((_, k) => k !== i));
  }
  return (
    <div className="space-y-3">
      {rows.length === 0 && (
        <p className="text-[11px] text-foreground/45">
          尚无视频；新增后填入 thumbnail 与至少一种 mp4/webm URL
        </p>
      )}
      {rows.map((m, i) => (
        <div key={i} className="space-y-1.5 rounded-lg border border-border/40 bg-card/40 p-2.5">
          <div className="flex items-center gap-1">
            <Input
              value={m.name}
              onChange={(e) => patch(i, { name: e.target.value })}
              placeholder={`视频名称（如 Trailer #${i + 1}）`}
              className="h-8 flex-1 text-xs"
            />
            <RowToolbar i={i} total={rows.length} onMove={move} onRemove={remove} />
          </div>
          <Input
            value={m.thumbnail}
            onChange={(e) => patch(i, { thumbnail: e.target.value })}
            placeholder="缩略图 URL"
            className="h-8 text-xs"
          />
          <div className="grid gap-1.5 sm:grid-cols-2">
            <Input
              value={m.mp4_480}
              onChange={(e) => patch(i, { mp4_480: e.target.value })}
              placeholder="MP4 480p URL"
              className="h-8 text-xs"
            />
            <Input
              value={m.mp4Max}
              onChange={(e) => patch(i, { mp4Max: e.target.value })}
              placeholder="MP4 max URL"
              className="h-8 text-xs"
            />
            <Input
              value={m.webm480}
              onChange={(e) => patch(i, { webm480: e.target.value })}
              placeholder="WebM 480p URL"
              className="h-8 text-xs"
            />
            <Input
              value={m.webmMax}
              onChange={(e) => patch(i, { webmMax: e.target.value })}
              placeholder="WebM max URL"
              className="h-8 text-xs"
            />
          </div>
          {/* 新版流媒体清单（DASH / HLS）：很多新游戏只下发这种字段。
              三个输入框默认隐藏在「流媒体清单」分隔下，避免老用户视觉过载。 */}
          <div className="space-y-1.5 border-t border-border/30 pt-2">
            <p className="text-[10px] font-medium uppercase tracking-wider text-foreground/45">
              流媒体清单（新版字段，2024 年起）
            </p>
            <Input
              value={m.hlsH264}
              onChange={(e) => patch(i, { hlsH264: e.target.value })}
              placeholder="HLS H.264 URL（.m3u8，Safari 可直接播）"
              className="h-8 text-xs"
            />
            <div className="grid gap-1.5 sm:grid-cols-2">
              <Input
                value={m.dashH264}
                onChange={(e) => patch(i, { dashH264: e.target.value })}
                placeholder="DASH H.264 URL（.mpd）"
                className="h-8 text-xs"
              />
              <Input
                value={m.dashAv1}
                onChange={(e) => patch(i, { dashAv1: e.target.value })}
                placeholder="DASH AV1 URL（.mpd）"
                className="h-8 text-xs"
              />
            </div>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/15"
      >
        <Plus className="h-3 w-3" />
        新增视频
      </button>
    </div>
  );
}

// ────── 截图列表 ──────

function ScreenshotsEditor({
  rows,
  onChange,
}: {
  rows: ScreenshotRow[];
  onChange: (rows: ScreenshotRow[]) => void;
}) {
  function add() {
    onChange([...rows, { path_thumbnail: '', path_full: '' }]);
  }
  function patch(i: number, p: Partial<ScreenshotRow>) {
    const next = rows.slice();
    next[i] = { ...next[i], ...p };
    onChange(next);
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }
  function remove(i: number) {
    onChange(rows.filter((_, k) => k !== i));
  }
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="text-[11px] text-foreground/45">尚无截图</p>}
      {rows.map((s, i) => (
        <div
          key={i}
          className="grid grid-cols-[60px,1fr,1fr,auto] items-center gap-1.5 rounded-lg border border-border/40 bg-card/40 p-2"
        >
          {/* 缩略图预览 */}
          <div className="aspect-video w-full overflow-hidden rounded bg-foreground/5">
            {s.path_thumbnail || s.path_full ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={s.path_thumbnail || s.path_full}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : null}
          </div>
          <Input
            value={s.path_thumbnail}
            onChange={(e) => patch(i, { path_thumbnail: e.target.value })}
            placeholder="缩略图 URL"
            className="h-8 text-xs"
          />
          <Input
            value={s.path_full}
            onChange={(e) => patch(i, { path_full: e.target.value })}
            placeholder="全图 URL"
            className="h-8 text-xs"
          />
          <RowToolbar i={i} total={rows.length} onMove={move} onRemove={remove} />
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/15"
      >
        <Plus className="h-3 w-3" />
        新增截图
      </button>
    </div>
  );
}

function RowToolbar({
  i,
  total,
  onMove,
  onRemove,
}: {
  i: number;
  total: number;
  onMove: (i: number, dir: -1 | 1) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => onMove(i, -1)}
        disabled={i === 0}
        className={cn(
          'grid h-7 w-7 place-items-center rounded text-foreground/45',
          i === 0 ? 'opacity-30' : 'hover:bg-foreground/5 hover:text-foreground',
        )}
        title="上移"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onMove(i, 1)}
        disabled={i === total - 1}
        className={cn(
          'grid h-7 w-7 place-items-center rounded text-foreground/45',
          i === total - 1 ? 'opacity-30' : 'hover:bg-foreground/5 hover:text-foreground',
        )}
        title="下移"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onRemove(i)}
        className="grid h-7 w-7 place-items-center rounded text-foreground/40 hover:text-destructive"
        title="删除"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
