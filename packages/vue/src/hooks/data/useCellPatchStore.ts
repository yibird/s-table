import { shallowRef, watch, type Ref } from 'vue';
import type { Row, RowData, Table, TableFeatures } from '@tanstack/vue-table';
import { applyEditingValues } from '@zchengfeng/s-table-core';
import type { STableColumn, STableEditPatch, STableRowKey } from '../../types';
import { encodeRowKey } from '../../utils';

export interface CellPatchRowEntry<TData extends RowData> {
  rowKey: STableRowKey;
  originalRecord: TData;
  patchedRecord: TData;
  values: Record<string, unknown>;
  revision: number;
}

export interface CellPatchInput {
  rowKey: STableRowKey;
  values: Record<string, unknown>;
}

type UseCellPatchStoreOptions<TData extends RowData> = {
  dataSource: Readonly<Ref<TData[]>>;
  columnMap: Readonly<Ref<ReadonlyMap<string, STableColumn<TData>>>>;
  getTable: () => Table<TableFeatures, TData> | undefined;
};

/**
 * O(1) 脏单元格 Patch Store：
 * - 在 `updateMode: 'patch'` 与 `applyCellPatches()` 下提供即时表内刷新，不复制 dataSource、不重建 coreRowModel；
 * - 保持原始 dataSource 不可变；当父层替换 dataSource（如保存刷新）时自动清空对应补丁；
 * - 为渲染层、导出、复制与二次编辑提供透明的最新值/记录视图。
 */
export const useCellPatchStore = <TData extends RowData>({
  dataSource,
  columnMap,
  getTable,
}: UseCellPatchStoreOptions<TData>) => {
  const entries = new Map<string, CellPatchRowEntry<TData>>();
  /** 仅当补丁集合发生写/清时递增，普通无补丁表格完全不进入 Map 查询。 */
  const storeVersion = shallowRef(0);
  const hasAnyPatches = shallowRef(false);
  let nextRevision = 0;

  const bumpVersion = () => {
    hasAnyPatches.value = entries.size > 0;
    storeVersion.value++;
  };

  // 数据源根引用替换时默认视为新快照，自动清除旧脏补丁避免新旧数据串味。
  watch(dataSource, () => {
    if (entries.size === 0) return;
    entries.clear();
    bumpVersion();
  });

  /**
   * 触碰补丁版本号以建立响应式依赖。
   *
   * 补丁存放在普通 Map 中（O(1) 查询、不触发深层代理），响应式失效完全依赖版本号：
   * 渲染函数 / computed 只要读到它，补丁写入或清空时就会重新求值。
   */
  const trackStoreVersion = () => storeVersion.value;

  /** 建立响应式追踪后返回底层补丁 Map。 */
  const trackEntries = () => {
    trackStoreVersion();
    return entries;
  };

  const getRowEntry = (rowId: string): CellPatchRowEntry<TData> | undefined => {
    if (!hasAnyPatches.value) return undefined;
    return trackEntries().get(rowId);
  };

  /** O(1) 读取单元格最新显示值（优先命中脏补丁，否则回退 TanStack 原始取值）。 */
  const getCellValue = (rowId: string, columnId: string, fallback: () => unknown): unknown => {
    if (!hasAnyPatches.value) return fallback();
    const entry = trackEntries().get(rowId);
    if (entry && Object.prototype.hasOwnProperty.call(entry.values, columnId)) {
      return entry.values[columnId];
    }
    return fallback();
  };

  /** 判断单元格是否处于脏态（已提交 patch 但尚未回写 dataSource）。 */
  const isCellDirty = (rowId: string, columnId: string): boolean => {
    if (!hasAnyPatches.value) return false;
    const entry = trackEntries().get(rowId);
    return Boolean(entry && Object.prototype.hasOwnProperty.call(entry.values, columnId));
  };

  /** 读取单行补丁版本号（供 cellRenderCache 仅失效该行，其余 99.9% 行保持缓存命中）。 */
  const getRowRevision = (rowId: string): number => {
    if (!hasAnyPatches.value) return 0;
    return trackEntries().get(rowId)?.revision ?? 0;
  };

  /** 解析行的最新有效记录（无补丁时直接返回原始引用，零分配）。 */
  const resolveRecord = (rowId: string, fallbackRecord: TData): TData => {
    if (!hasAnyPatches.value) return fallbackRecord;
    return trackEntries().get(rowId)?.patchedRecord ?? fallbackRecord;
  };

  /** 写入一条已计算好的行补丁（供 useEditing commit 直接复用，避免重复计算 nextRecord）。 */
  const writePatch = (
    rowId: string,
    rowKey: STableRowKey,
    originalRecord: TData,
    values: Readonly<Record<string, unknown>>,
    nextRecord: TData
  ): STableEditPatch<TData> => {
    const existing = entries.get(rowId);
    const previousRecord = existing?.patchedRecord ?? originalRecord;
    const mergedValues = existing ? { ...existing.values, ...values } : { ...values };
    const revision = ++nextRevision;
    entries.set(rowId, {
      rowKey,
      originalRecord: existing?.originalRecord ?? originalRecord,
      patchedRecord: nextRecord,
      values: mergedValues,
      revision,
    });
    bumpVersion();
    return {
      rowKey,
      values: { ...values },
      previousRecord,
      nextRecord,
      revision,
    };
  };

  /** O(K) 批量写入外部命令式单元格补丁，返回实际生效的行数。 */
  const applyCellPatches = (patches: ReadonlyArray<CellPatchInput>): number => {
    if (patches.length === 0) return 0;
    const rowsById = getTable()?.getCoreRowModel().rowsById;
    if (!rowsById) return 0;
    const cols = columnMap.value;
    let applied = 0;

    for (let i = 0; i < patches.length; i++) {
      const patch = patches[i]!;
      const rowId = encodeRowKey(patch.rowKey);
      const row = rowsById[rowId] as Row<TableFeatures, TData> | undefined;
      if (!row) continue;
      const valueKeys = Object.keys(patch.values);
      if (valueKeys.length === 0) continue;

      const existing = entries.get(rowId);
      const baseRecord = existing?.patchedRecord ?? row.original;
      const nextRecord = applyEditingValues(baseRecord, patch.values, (id) => cols.get(id));
      const mergedValues = existing ? { ...existing.values, ...patch.values } : { ...patch.values };
      entries.set(rowId, {
        rowKey: patch.rowKey,
        originalRecord: existing?.originalRecord ?? row.original,
        patchedRecord: nextRecord,
        values: mergedValues,
        revision: ++nextRevision,
      });
      applied++;
    }

    if (applied > 0) bumpVersion();
    return applied;
  };

  /** 获取全部尚未同步回 dataSource 的脏行快照。 */
  const getDirtyChanges = (): STableEditPatch<TData>[] => {
    if (entries.size === 0) return [];
    const result: STableEditPatch<TData>[] = [];
    for (const entry of entries.values()) {
      result.push({
        rowKey: entry.rowKey,
        values: { ...entry.values },
        previousRecord: entry.originalRecord,
        nextRecord: entry.patchedRecord,
        revision: entry.revision,
      });
    }
    return result;
  };

  /** 清理指定行（或全部）脏补丁。 */
  const clearDirtyChanges = (rowKeys?: STableRowKey[]) => {
    if (entries.size === 0) return;
    if (!rowKeys) {
      entries.clear();
      bumpVersion();
      return;
    }
    let changed = false;
    for (const key of rowKeys) {
      if (entries.delete(encodeRowKey(key))) changed = true;
    }
    if (changed) bumpVersion();
  };

  return {
    hasAnyPatches,
    getRowEntry,
    getCellValue,
    isCellDirty,
    getRowRevision,
    resolveRecord,
    writePatch,
    applyCellPatches,
    getDirtyChanges,
    clearDirtyChanges,
  };
};
