'use client';

import { useCallback, useMemo, useState } from 'react';

/**
 * 通用的「列表批量选择」hook：
 *
 *   const ids = useMemo(() => items.map((it) => it.id), [items]);
 *   const sel = useBulkSelection(ids);
 *
 *   sel.selectedIds      → string[]
 *   sel.count            → number（同 selectedIds.length）
 *   sel.isSelected(id)   → 单条是否选中
 *   sel.toggle(id)       → 切换单条
 *   sel.set(id, v)       → 强制设置单条
 *   sel.selectAll()      → 选中当前 visibleIds 全部
 *   sel.clear()          → 清空选中
 *   sel.toggleAll()      → 若全选则清空，否则全选
 *   sel.allSelected      → 当前 visibleIds 是否全部已选中（视图层用来给"全选"checkbox 打 ✓）
 *   sel.someSelected     → 部分选中（用于 indeterminate）
 *
 * 设计点：
 *   - 选中态用 Set，O(1) 查询
 *   - visibleIds 变化时不主动清理：跨页 / 跨筛选保留之前的选中，
 *     这样翻页后回来还在；想清理调用 clear()。
 *     但 allSelected / someSelected 始终以 visibleIds 为准，避免"全选"出现假阳性。
 *   - 提交批量操作前，调用 selectedIds 即可拿到当前选中的全部 id（不限可见范围）。
 *     如果只想提交"当前可见且选中"的 → 用 selectedInVisible。
 */
export interface BulkSelectionApi {
  selectedIds: string[];
  selectedInVisible: string[];
  count: number;
  isSelected: (id: string) => boolean;
  toggle: (id: string) => void;
  set: (id: string, v: boolean) => void;
  selectAll: () => void;
  clear: () => void;
  toggleAll: () => void;
  allSelected: boolean;
  someSelected: boolean;
}

export function useBulkSelection(visibleIds: readonly string[]): BulkSelectionApi {
  const [set, setSet] = useState<Set<string>>(() => new Set());

  const selectedIds = useMemo(() => Array.from(set), [set]);
  const selectedInVisible = useMemo(
    () => visibleIds.filter((id) => set.has(id)),
    [visibleIds, set],
  );

  const isSelected = useCallback((id: string) => set.has(id), [set]);

  const toggle = useCallback((id: string) => {
    setSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const setOne = useCallback((id: string, v: boolean) => {
    setSet((prev) => {
      if (v === prev.has(id)) return prev;
      const next = new Set(prev);
      if (v) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSet((prev) => {
      const next = new Set(prev);
      for (const id of visibleIds) next.add(id);
      return next;
    });
  }, [visibleIds]);

  const clear = useCallback(() => {
    setSet((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);

  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => set.has(id));
  const someSelected = !allSelected && visibleIds.some((id) => set.has(id));

  const toggleAll = useCallback(() => {
    if (allSelected) clear();
    else selectAll();
  }, [allSelected, clear, selectAll]);

  return {
    selectedIds,
    selectedInVisible,
    count: set.size,
    isSelected,
    toggle,
    set: setOne,
    selectAll,
    clear,
    toggleAll,
    allSelected,
    someSelected,
  };
}
