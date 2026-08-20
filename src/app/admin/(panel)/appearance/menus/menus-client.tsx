'use client';

import { useState } from 'react';
import { Plus, Save, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { toast } from 'sonner';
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
import { api, ApiError } from '@/lib/fetcher';
import { cn } from '@/lib/utils';
import { MenuIcon } from '@/components/public/menu-icon';

type Location = 'PRIMARY' | 'FOOTER' | 'MOBILE' | 'EXTRA';

interface MenuItem {
  id: string;
  label: string;
  url: string;
  target: string;
  icon: string | null;
  parentId: string | null;
  sort: number;
}

interface Menu {
  id: string;
  name: string;
  location: Location;
  items: MenuItem[];
}

const ALL_LOCATIONS: Location[] = ['PRIMARY', 'FOOTER', 'MOBILE', 'EXTRA'];
const LOCATION_LABEL: Record<Location, string> = {
  PRIMARY: '主菜单（顶部导航）',
  FOOTER: '页脚菜单',
  MOBILE: '移动端菜单',
  EXTRA: '附加菜单',
};
const ROOT_MENU_VALUE = '__root__';

function ensureMenu(menus: Menu[], loc: Location): Menu {
  const found = menus.find((m) => m.location === loc);
  if (found) return found;
  return { id: `tmp-${loc}`, name: LOCATION_LABEL[loc], location: loc, items: [] };
}

export function MenusClient({ initial }: { initial: Menu[] }) {
  const [menus, setMenus] = useState<Menu[]>(() =>
    ALL_LOCATIONS.map((loc) => ensureMenu(initial, loc)),
  );
  const [activeLoc, setActiveLoc] = useState<Location>('PRIMARY');
  const [saving, setSaving] = useState(false);

  const active = menus.find((m) => m.location === activeLoc)!;
  const supportsHierarchy = activeLoc === 'PRIMARY';

  function update(loc: Location, fn: (menu: Menu) => Menu) {
    setMenus((arr) => arr.map((m) => (m.location === loc ? fn(m) : m)));
  }

  function addItem() {
    update(activeLoc, (m) => ({
      ...m,
      items: [
        ...m.items,
        {
          id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: '新菜单项',
          url: '/',
          target: '_self',
          icon: null,
          parentId: null,
          sort: 0,
        },
      ],
    }));
  }

  function patchItem(id: string, patch: Partial<MenuItem>) {
    update(activeLoc, (m) => ({
      ...m,
      items: m.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  }

  function hasChildren(item: MenuItem, items = active.items) {
    return items.some((candidate) => candidate.parentId === item.id);
  }

  function canBecomeChild(item: MenuItem, items = active.items) {
    return !hasChildren(item, items);
  }

  function parentCandidates(item: MenuItem) {
    return active.items.filter(
      (candidate) =>
        candidate.id !== item.id &&
        !candidate.parentId &&
        // A menu that already owns children would otherwise create a third level.
        (item.parentId === candidate.id || canBecomeChild(item)),
    );
  }

  function displayItems(items: MenuItem[]) {
    const bySort = (a: MenuItem, b: MenuItem) => a.sort - b.sort || a.label.localeCompare(b.label);
    const roots = items.filter((item) => !item.parentId).sort(bySort);
    const childrenByParent = new Map<string, MenuItem[]>();
    for (const item of items) {
      if (!item.parentId) continue;
      const children = childrenByParent.get(item.parentId) ?? [];
      children.push(item);
      childrenByParent.set(item.parentId, children);
    }
    return roots.flatMap((root) => [root, ...(childrenByParent.get(root.id) ?? []).sort(bySort)]);
  }

  function removeItem(id: string) {
    update(activeLoc, (m) => {
      // Keep children usable if their grouping item is removed.
      const items = m.items
        .filter((it) => it.id !== id)
        .map((it) => (it.parentId === id ? { ...it, parentId: null } : it));
      return { ...m, items };
    });
  }

  function moveItem(id: string, dir: -1 | 1) {
    update(activeLoc, (m) => {
      const current = m.items.find((item) => item.id === id);
      if (!current) return m;
      const siblings = m.items
        .filter((item) => item.parentId === current.parentId)
        .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label));
      const idx = siblings.findIndex((item) => item.id === id);
      if (idx < 0) return m;
      const j = idx + dir;
      if (j < 0 || j >= siblings.length) return m;
      [siblings[idx], siblings[j]] = [siblings[j], siblings[idx]];
      const sortById = new Map(siblings.map((item, index) => [item.id, index]));
      return {
        ...m,
        items: m.items.map((item) =>
          sortById.has(item.id) ? { ...item, sort: sortById.get(item.id)! } : item,
        ),
      };
    });
  }

  async function save() {
    setSaving(true);
    try {
      await api(`/api/admin/menus`, {
        method: 'PUT',
        body: {
          location: active.location,
          name: active.name,
          items: active.items.map((it, i) => ({
            // IDs are source references while the repository replaces the whole tree.
            // Keep temporary IDs too, otherwise a new child cannot resolve its new parent.
            id: it.id,
            label: it.label,
            url: it.url,
            target: it.target,
            icon: it.icon,
            parentId: it.parentId,
            sort: it.sort || i,
          })),
        },
      });
      toast.success('已保存');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">菜单管理</h1>
          <p className="mt-1 text-xs text-foreground/55">自定义前台导航 / 页脚 / 移动端菜单</p>
        </div>
        <Button onClick={save} disabled={saving}>
          <Save className="mr-1 h-3.5 w-3.5" />
          {saving ? '保存中…' : '保存当前菜单'}
        </Button>
      </header>

      <div className="flex flex-wrap gap-1">
        {ALL_LOCATIONS.map((loc) => (
          <button
            key={loc}
            type="button"
            onClick={() => setActiveLoc(loc)}
            className={cn(
              'rounded-full px-4 py-1.5 text-xs',
              activeLoc === loc
                ? 'bg-primary text-primary-foreground'
                : 'border border-border/60 text-foreground/65',
            )}
          >
            {LOCATION_LABEL[loc]}
          </button>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold">{LOCATION_LABEL[activeLoc]}</h3>
          <Button onClick={addItem} variant="outline" size="sm">
            <Plus className="mr-1 h-3.5 w-3.5" />
            添加菜单项
          </Button>
        </div>

        <p className="rounded-lg border border-dashed border-primary/30 bg-primary/5 px-3 py-2 text-[11px] text-foreground/70">
          {activeLoc === 'MOBILE' && '移动端底部导航栏：建议 3–5 项。'}
          <span className="ml-1">
            {supportsHierarchy
              ? '主菜单支持一级与二级菜单；有子菜单的项目会自动作为分组，不能填写 URL 或新窗口。'
              : '二级菜单仅支持主菜单，会在桌面顶部导航和移动端抽屉中显示。'}
          </span>
          <strong className="mx-1">icon</strong>
          字段支持两种写法：
          <span className="ml-1 rounded bg-card px-1.5 py-0.5 font-mono text-[10px]">
            完整 SVG 代码
          </span>
          （推荐，最灵活）或
          <span className="ml-1 rounded bg-card px-1.5 py-0.5 font-mono text-[10px]">
            lucide 名
          </span>
          （如 home / heart）。粘贴 SVG 时可拖拽下角放大输入框。
        </p>

        {active.items.length === 0 ? (
          <p className="py-10 text-center text-xs text-foreground/55">暂无菜单项</p>
        ) : (
          <ul className="space-y-2">
            {displayItems(active.items).map((it, i) => {
              const isGroup = supportsHierarchy && hasChildren(it);
              const isChild = supportsHierarchy && !!it.parentId;
              const candidates = supportsHierarchy ? parentCandidates(it) : [];
              return (
                <li
                  key={it.id}
                  className={cn(
                    'grid grid-cols-[28px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(150px,1.2fr)_88px_28px_28px_28px] items-start gap-2 rounded-xl border border-border/40 p-2',
                    isChild && 'ml-5 border-primary/20 bg-primary/[0.025]',
                  )}
                >
                  <span className="pt-2 text-center text-[10px] text-foreground/45">{i + 1}</span>
                  <div className="space-y-1">
                    <Input
                      value={it.label}
                      onChange={(e) => patchItem(it.id, { label: e.target.value })}
                      placeholder="名称"
                      className="h-8 text-sm"
                    />
                    <span
                      className={cn(
                        'block text-[10px] text-foreground/45',
                        isChild && 'text-primary/75',
                      )}
                    >
                      {isChild ? '二级菜单' : isGroup ? '菜单分组' : '一级菜单'}
                    </span>
                  </div>
                  <Select
                    value={isGroup ? ROOT_MENU_VALUE : (it.parentId ?? ROOT_MENU_VALUE)}
                    onValueChange={(value) =>
                      patchItem(it.id, { parentId: value === ROOT_MENU_VALUE ? null : value })
                    }
                    disabled={isGroup || !supportsHierarchy}
                  >
                    <SelectTrigger className="h-8 rounded-md text-xs">
                      <SelectValue placeholder="选择父菜单" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ROOT_MENU_VALUE}>顶级菜单</SelectItem>
                      {candidates.map((candidate) => (
                        <SelectItem key={candidate.id} value={candidate.id}>
                          {candidate.label || '未命名菜单'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="space-y-1">
                    <Input
                      value={isGroup ? '' : it.url}
                      onChange={(e) => patchItem(it.id, { url: e.target.value })}
                      placeholder={isGroup ? '菜单分组不设置 URL' : 'URL'}
                      disabled={isGroup}
                      className="h-8 text-sm"
                    />
                    {isGroup && (
                      <span className="block text-[10px] text-foreground/45">
                        有子菜单时不可跳转
                      </span>
                    )}
                  </div>
                  {/* 图标：左侧实时预览（SVG / lucide 都能解析），右侧 Textarea 同时接受 SVG 与 lucide 名 */}
                  <div className="flex items-start gap-1.5">
                    <span
                      className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border/50 bg-background text-foreground/65"
                      title="实时预览"
                    >
                      <MenuIcon icon={it.icon} className="h-4 w-4" />
                    </span>
                    <Textarea
                      value={it.icon ?? ''}
                      onChange={(e) => patchItem(it.id, { icon: e.target.value || null })}
                      placeholder="home / heart / settings… 或 <svg>…</svg>"
                      rows={1}
                      className="min-h-8 resize-y rounded-md py-1 font-mono text-[11px] leading-tight"
                    />
                  </div>
                  <Select
                    value={isGroup ? '_self' : it.target}
                    onValueChange={(v) => patchItem(it.id, { target: v })}
                    disabled={isGroup}
                  >
                    <SelectTrigger className="h-8 rounded-md text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_self">本窗口</SelectItem>
                      <SelectItem value="_blank">新窗口</SelectItem>
                    </SelectContent>
                  </Select>
                  <button
                    type="button"
                    onClick={() => moveItem(it.id, -1)}
                    className="mt-0.5 grid h-7 w-7 place-items-center rounded text-foreground/50 hover:bg-foreground/5"
                    title="上移"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(it.id, 1)}
                    className="mt-0.5 grid h-7 w-7 place-items-center rounded text-foreground/50 hover:bg-foreground/5"
                    title="下移"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(it.id)}
                    className="mt-0.5 grid h-7 w-7 place-items-center rounded text-destructive hover:bg-destructive/10"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
