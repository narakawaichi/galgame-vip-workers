'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import * as Icons from 'lucide-react';
import {
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Save,
  Trash2,
  ExternalLink,
  Settings2,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import {
  BLOCK_TYPE_META,
  type BlockConfigByType,
  type BlockStyle,
  type LayoutBlockDTO,
  type LayoutBlockType,
} from '@/lib/layout/types';
import { DEFAULT_BLOCK_CONFIG, DEFAULT_BLOCK_STYLE } from '@/lib/layout/defaults';
import { BlockContentForm } from './block-content-form';
import { BlockStyleForm } from './block-style-form';

interface CategoryOpt {
  slug: string;
  name: string;
  type: 'ARTICLE' | 'GAME' | 'PHOTO';
}

interface Props {
  scope: string;
  initialBlocks: LayoutBlockDTO[];
  categories: CategoryOpt[];
}

/**
 * 「首页布局」拖拽编辑器
 *
 * 状态管理简化原则：
 *   - 列表内排序 -> 立即调用 PATCH /api/admin/layout/:scope?sort=1 持久化
 *   - 单块「内容/样式」编辑 -> 内置脏标志，点击「保存修改」才提交 PATCH
 *   - 启用/禁用 -> 立即提交 PATCH（没有撤销成本）
 *   - 删除 / 新增 -> 立即提交，本地同步状态
 *
 * 这样既兼顾「拖拽顺手」，又避免「打字一个字段提交一次 API」。
 */
export function LayoutEditorClient({ scope, initialBlocks, categories }: Props) {
  const confirm = useConfirm();
  const [blocks, setBlocks] = useState<LayoutBlockDTO[]>(initialBlocks);
  const [activeId, setActiveId] = useState<string | null>(initialBlocks[0]?.id ?? null);
  const [tab, setTab] = useState<'content' | 'style'>('content');
  // 当前选中块的草稿；从 blocks[activeId] 派生，但用户每次编辑会立即写到 draft，提交时再写回 blocks
  const [draft, setDraft] = useState<LayoutBlockDTO | null>(initialBlocks[0] ?? null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);

  // activeId 变化时重置 draft
  useEffect(() => {
    const found = blocks.find((b) => b.id === activeId) ?? null;
    setDraft(found);
    setDirty(false);
  }, [activeId, blocks]);

  // 离开页面前提示未保存
  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  /** 切换选中块；若当前 draft 有未保存改动，先确认 */
  async function selectBlock(id: string) {
    if (id === activeId) return;
    if (dirty) {
      const ok = await confirm({
        title: '当前块有未保存的改动',
        description: '切换后当前未保存的修改将丢失。',
        tone: 'warning',
        confirmText: '丢弃并切换',
      });
      if (!ok) return;
    }
    setActiveId(id);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const oldIndex = blocks.findIndex((b) => b.id === e.active.id);
    const newIndex = blocks.findIndex((b) => b.id === e.over!.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(blocks, oldIndex, newIndex);
    // 重新分配 sort（10 间隔，便于以后插入）
    const reindexed = next.map((b, i) => ({ ...b, sort: i * 10 }));
    setBlocks(reindexed);
    void persistSort(reindexed);
  }

  async function persistSort(list: LayoutBlockDTO[]) {
    try {
      await api(`/api/admin/layout/${scope}`, {
        method: 'PATCH',
        body: { items: list.map((b) => ({ id: b.id, sort: b.sort })) },
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '排序保存失败');
    }
  }

  async function addBlock(type: LayoutBlockType) {
    setShowAddMenu(false);
    try {
      const r = await api<{ id: string }>(`/api/admin/layout/${scope}`, {
        method: 'POST',
        body: {
          type,
          enabled: true,
          config: DEFAULT_BLOCK_CONFIG[type],
          style: DEFAULT_BLOCK_STYLE,
        },
      });
      const newBlock: LayoutBlockDTO = {
        id: r.id,
        scope,
        type,
        sort: (blocks.at(-1)?.sort ?? 0) + 10,
        enabled: true,
        config: DEFAULT_BLOCK_CONFIG[type] as BlockConfigByType[LayoutBlockType],
        style: DEFAULT_BLOCK_STYLE,
      };
      setBlocks((b) => [...b, newBlock]);
      setActiveId(r.id);
      toast.success(`已添加「${typeLabel(type)}」块`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '添加失败');
    }
  }

  async function deleteBlock(id: string) {
    if (
      !(await confirm({
        title: '删除该块？',
        description: '删除后无法恢复，前台页面将不再渲染该块。',
        tone: 'danger',
        confirmText: '删除',
      }))
    )
      return;
    try {
      await api(`/api/admin/layout/${scope}/${id}`, { method: 'DELETE' });
      setBlocks((b) => b.filter((x) => x.id !== id));
      if (activeId === id) setActiveId(null);
      toast.success('已删除');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败');
    }
  }

  async function toggleEnabled(id: string) {
    const b = blocks.find((x) => x.id === id);
    if (!b) return;
    const nextEnabled = !b.enabled;
    // 乐观更新
    setBlocks((bs) => bs.map((x) => (x.id === id ? { ...x, enabled: nextEnabled } : x)));
    if (draft?.id === id) setDraft({ ...draft, enabled: nextEnabled });
    try {
      await api(`/api/admin/layout/${scope}/${id}`, {
        method: 'PATCH',
        body: { type: b.type, enabled: nextEnabled, config: b.config, style: b.style },
      });
    } catch (err) {
      // 回滚
      setBlocks((bs) => bs.map((x) => (x.id === id ? { ...x, enabled: !nextEnabled } : x)));
      toast.error(err instanceof ApiError ? err.message : '切换失败');
    }
  }

  async function saveDraft() {
    if (!draft) return;
    setSaving(true);
    try {
      await api(`/api/admin/layout/${scope}/${draft.id}`, {
        method: 'PATCH',
        body: {
          type: draft.type,
          enabled: draft.enabled,
          config: draft.config,
          style: draft.style,
        },
      });
      setBlocks((bs) => bs.map((x) => (x.id === draft.id ? draft : x)));
      setDirty(false);
      toast.success('已保存，前台 60s 内生效');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  function patchDraftConfig(patch: Partial<BlockConfigByType[LayoutBlockType]>) {
    if (!draft) return;
    setDraft({
      ...draft,
      config: { ...draft.config, ...patch } as BlockConfigByType[LayoutBlockType],
    });
    setDirty(true);
  }
  function patchDraftStyle(patch: Partial<BlockStyle>) {
    if (!draft) return;
    setDraft({ ...draft, style: { ...draft.style, ...patch } });
    setDirty(true);
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">首页布局</h1>
          <p className="mt-1 text-xs text-foreground/55">
            拖拽块调整顺序 · 点击块编辑内容与样式 · 保存后前台 60s 内生效
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/60 bg-card px-3 text-xs hover:border-primary/50 hover:text-primary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            预览首页
          </a>
          <div className="relative">
            <Button onClick={() => setShowAddMenu((v) => !v)}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              新增块
            </Button>
            {showAddMenu && (
              <div
                className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-xl border border-border/60 bg-card shadow-card-float"
                role="menu"
              >
                {BLOCK_TYPE_META.map((m) => {
                  const Icon = resolveLucide(m.icon);
                  return (
                    <button
                      key={m.type}
                      type="button"
                      onClick={() => addBlock(m.type)}
                      className="hover:bg-primary/8 flex w-full items-start gap-2 px-3 py-2 text-left text-xs"
                    >
                      {Icon && (
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{m.label}</span>
                        <span className="block truncate text-[11px] text-foreground/55">
                          {m.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* 左侧：块列表 + 拖拽 */}
        <div className="rounded-2xl border border-border/60 bg-card p-2">
          <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
            <Layers className="mr-1 inline h-3 w-3" />
            块列表（{blocks.length}）
          </div>
          {blocks.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-foreground/55">
              暂无块，点击右上角「新增块」添加。
            </p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext
                items={blocks.map((b) => b.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul className="space-y-1">
                  {blocks.map((b) => (
                    <SortableRow
                      key={b.id}
                      block={b}
                      active={activeId === b.id}
                      dirty={dirty && draft?.id === b.id}
                      onActivate={() => selectBlock(b.id)}
                      onToggle={() => toggleEnabled(b.id)}
                      onDelete={() => deleteBlock(b.id)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* 右侧：选中块的内容 / 样式编辑 */}
        <div className="rounded-2xl border border-border/60 bg-card p-4">
          {!draft ? (
            <div className="grid h-64 place-items-center rounded-xl border border-dashed border-border/60 text-xs text-foreground/55">
              选择左侧一个块开始编辑
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                    {typeLabel(draft.type)}
                  </div>
                  <h2 className="font-display text-lg font-semibold">块编辑</h2>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-border/60 bg-background/40 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setTab('content')}
                      className={cn(
                        'rounded-lg px-3 py-1.5 transition',
                        tab === 'content' ? 'bg-card shadow-card-soft' : 'text-foreground/55',
                      )}
                    >
                      <Settings2 className="mr-1 inline h-3 w-3" />
                      内容
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('style')}
                      className={cn(
                        'rounded-lg px-3 py-1.5 transition',
                        tab === 'style' ? 'bg-card shadow-card-soft' : 'text-foreground/55',
                      )}
                    >
                      样式
                    </button>
                  </div>
                  <Button onClick={saveDraft} disabled={!dirty || saving}>
                    <Save className="mr-1 h-3.5 w-3.5" />
                    {saving ? '保存中…' : dirty ? '保存修改' : '已保存'}
                  </Button>
                </div>
              </div>
              {tab === 'content' ? (
                <BlockContentForm
                  draft={draft}
                  categories={categories}
                  onPatch={patchDraftConfig}
                />
              ) : (
                <BlockStyleForm style={draft.style} onPatch={patchDraftStyle} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────
// 辅助
// ────────────────────────────────────────────────

function typeLabel(t: LayoutBlockType): string {
  return BLOCK_TYPE_META.find((m) => m.type === t)?.label ?? t;
}

function resolveLucide(name: string): React.ComponentType<{ className?: string }> | null {
  const map = Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>;
  return map[name] ?? null;
}

interface SortableRowProps {
  block: LayoutBlockDTO;
  active: boolean;
  dirty: boolean;
  onActivate: () => void;
  onToggle: () => void;
  onDelete: () => void;
}

function SortableRow({ block, active, dirty, onActivate, onToggle, onDelete }: SortableRowProps) {
  const meta = useMemo(() => BLOCK_TYPE_META.find((m) => m.type === block.type), [block.type]);
  const Icon = meta ? resolveLucide(meta.icon) : null;

  const sortable = useSortable({ id: block.id });
  const style = {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
  };

  // 块预览标题：尽量从 config 里抽一个有意义的字段
  const preview = useMemo(() => {
    const cfg = block.config as unknown as Record<string, unknown>;
    const t = (cfg.title || cfg.eyebrow || cfg.alt || cfg.html) as string | undefined;
    if (typeof t === 'string' && t.trim()) {
      // RICH_TEXT / CUSTOM_HTML 抽出文本预览
      const stripped = t.replace(/<[^>]*>/g, '').trim();
      return stripped.length > 30 ? stripped.slice(0, 30) + '…' : stripped;
    }
    return null;
  }, [block.config]);

  return (
    <li ref={sortable.setNodeRef} style={style}>
      <div
        className={cn(
          'group flex items-center gap-1.5 rounded-xl px-2 py-2 text-xs transition',
          active ? 'bg-primary/10 ring-1 ring-primary/40' : 'hover:bg-foreground/5',
          !block.enabled && 'opacity-55',
        )}
      >
        {/* 拖拽手柄 */}
        <button
          type="button"
          {...sortable.attributes}
          {...sortable.listeners}
          className="cursor-grab text-foreground/35 hover:text-foreground/70 active:cursor-grabbing"
          aria-label="拖拽排序"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        {/* 主体可点击 */}
        <button type="button" onClick={onActivate} className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1.5">
            {Icon && <Icon className="h-3.5 w-3.5 text-primary" />}
            <span className="truncate font-medium">{meta?.label ?? block.type}</span>
            {dirty && (
              <span
                className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                title="有未保存的改动"
              />
            )}
          </div>
          {preview && <div className="truncate pl-5 text-[11px] text-foreground/55">{preview}</div>}
        </button>
        {/* 启用 / 禁用 */}
        <button
          type="button"
          onClick={onToggle}
          title={block.enabled ? '点击禁用' : '点击启用'}
          className="hover:bg-foreground/8 grid h-7 w-7 place-items-center rounded-lg text-foreground/45 hover:text-foreground"
        >
          {block.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
        {/* 删除 */}
        <button
          type="button"
          onClick={onDelete}
          title="删除"
          className="grid h-7 w-7 place-items-center rounded-lg text-foreground/45 opacity-0 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}
