import { computed, onBeforeUnmount, shallowRef, type Ref } from 'vue';
import { useDrag } from './useDrag';
import { useDragDropIndicator } from './useDragDropIndicator';
import type { ColumnDef, Row, RowData, TableFeatures } from '@tanstack/vue-table';
import { decodeRowKey, isInternalColumn } from '../../utils';
import { setNativeDragPreview } from '../../utils/dragGhost';
import { getTreeChildren } from '@zchengfeng/s-table-core';
import { createDragHandleColumn } from '../../presets/dragHandleColumn';
import type {
  STableDropPosition,
  STableRowDragConfig,
  STableRowOrderChangeEvent,
  STableTree,
} from '../../types';

/**
 * `useRowDrag` 的入参约束。
 */
type UseSTableRowDragOptions<TData extends RowData> = {
  /** 是否启用行拖拽。 */
  enabled: Readonly<Ref<boolean>>;
  /** 行拖拽行为配置。 */
  config: Readonly<Ref<STableRowDragConfig<TData> | undefined>>;
  tree?: Readonly<Ref<STableTree<TData> | undefined>>;
  /** 惰性获取完整原始数据源，仅在 drop 时创建重排副本。 */
  getDataSource: () => TData[];
  /** 惰性获取最终可见行模型，用于把 TanStack 原始 row.index 映射为交互索引。 */
  getRows: () => Row<TableFeatures, TData>[];
  /** 当前是否允许调整手工顺序；排序激活时应返回 false。 */
  canReorder?: () => boolean;
  /** 行顺序变化的回调。 */
  onRowOrderChange?: (payload: STableRowOrderChangeEvent<TData>) => void;
  /** 自定义拖拽句柄渲染函数（来自 slot）。 */
  renderDragHandle?: (scope: { record: TData; index: number }) => unknown;
};

/**
 * 行拖拽排序 Hook。
 *
 * 管理行拖拽状态，注入拖拽句柄列定义，Drop 时计算新行顺序并通过回调通知外部。
 *
 * @template TData 表格行数据类型。
 */
export const useRowDrag = <TData extends RowData>({
  enabled,
  config,
  tree,
  getDataSource,
  getRows,
  canReorder,
  onRowOrderChange,
  renderDragHandle,
}: UseSTableRowDragOptions<TData>) => {
  const currentDropPosition = shallowRef<STableDropPosition>('after');
  /**
   * 本次拖拽实际移动的行 id 集合：单选时只有起始行；多选时包含全部选中行。
   * 渲染层用它给整个有序块加高亮，并避免把块内行显示成投放目标。
   */
  const dragSourceRowIds = shallowRef<ReadonlySet<string>>(new Set());
  const getChildren = (record: TData): TData[] | undefined => getTreeChildren(record, tree?.value);
  const withChildren = (record: TData, children: TData[]): TData => {
    const config = tree?.value;
    if (config?.setChildren) return config.setChildren(record, children);
    return {
      ...(record as Record<string, unknown>),
      [config?.childrenColumnName ?? 'children']: children,
    } as TData;
  };
  const removeRecords = (source: readonly TData[], targets: ReadonlySet<TData>) => {
    const removed: TData[] = [];
    const walk = (items: readonly TData[]): TData[] => {
      const next: TData[] = [];
      for (const record of items) {
        if (targets.has(record)) {
          removed.push(record);
          continue;
        }
        const children = getChildren(record);
        if (children?.length) {
          const nested = walk(children);
          next.push(
            nested.length === children.length && nested.every((item, i) => item === children[i])
              ? record
              : withChildren(record, nested)
          );
        } else {
          next.push(record);
        }
      }
      return next;
    };
    return { data: walk(source), removed };
  };
  const insertRecords = (
    source: readonly TData[],
    target: TData,
    records: readonly TData[],
    position: STableDropPosition
  ): { data: TData[]; found: boolean } => {
    const next: TData[] = [];
    let found = false;
    for (const record of source) {
      if (record === target) {
        found = true;
        if (position === 'before') next.push(...records);
        if (position === 'inside') {
          next.push(withChildren(record, [...(getChildren(record) ?? []), ...records]));
        } else {
          next.push(record);
        }
        if (position === 'after') next.push(...records);
        continue;
      }
      const children = getChildren(record);
      if (children?.length) {
        const nested = insertRecords(children, target, records, position);
        if (nested.found) {
          found = true;
          next.push(withChildren(record, nested.data));
          continue;
        }
      }
      next.push(record);
    }
    return { data: next, found };
  };
  /** 一次拖拽的稳定身份快照；drop 时按 ID 重新解析，避免等待期间行插入导致索引错位。 */
  let dragSession: { sourceIds: readonly string[]; primaryId: string } | undefined;
  let dragOverRowId: string | undefined;
  /** 正在等待异步 beforeDrop 确认期间，阻止 dragend 提前清空拖拽态与视觉反馈。 */
  let isConfirmingDrop = false;
  let warnedTreeMultipleConflict = false;

  const resolveDragRows = (sourceIds: readonly string[]) => {
    const rows = getRows();
    const indexById = new Map(rows.map((row, index) => [row.id, index] as const));
    const resolved: Array<{ row: Row<TableFeatures, TData>; index: number }> = [];
    for (const id of sourceIds) {
      const index = indexById.get(id);
      if (index === undefined) return undefined;
      const row = rows[index];
      if (!row) return undefined;
      resolved.push({ row, index });
    }
    return { rows, indexById, resolved };
  };

  const canDragResolvedRows = (
    resolved: Array<{ row: Row<TableFeatures, TData>; index: number }>
  ) =>
    resolved.every(
      ({ row, index }) => config.value?.canDrag?.({ record: row.original, index }) !== false
    );

  const {
    isDragging,
    dragFromIndex,
    dragOverIndex,
    handleDragStart: handleRowDragStartBase,
    handleDragOver: handleRowDragOverBase,
    handleDragEnd: handleRowDragEndBase,
    handleDrop: handleRowDropBase,
  } = useDrag({
    getItemCount: () => getRows().length,
    canMove: canReorder,
    onMove: async () => {
      const session = dragSession;
      if (!session || canReorder?.() === false) return;
      // 起拖后允许数据在前方插入/删除；按稳定 row.id 在当前行模型中重新定位。
      const dataSourceSnapshot = getDataSource();
      const resolved = resolveDragRows(session.sourceIds);
      if (!resolved) return;
      const { rows, indexById, resolved: dragged } = resolved;
      // 等待异步确认前也可能发生权限变化，起拖集合中的任一行被拒绝则整块取消。
      if (!canDragResolvedRows(dragged)) return;

      const targetId = dragOverRowId;
      const targetIndex = targetId ? indexById.get(targetId) : undefined;
      if (targetIndex === undefined) return;
      const toRow = rows[targetIndex];
      if (!toRow || session.sourceIds.includes(toRow.id)) return;

      const primary = dragged.find(({ row }) => row.id === session.primaryId);
      if (!primary) return;
      const draggedRows = dragged.map(({ row }) => row);
      const fromIndices = dragged.map(({ index }) => index);
      const targetSet = new Set(draggedRows.map((row) => row.original));
      const removed = removeRecords(dataSourceSnapshot, targetSet);
      if (removed.removed.length === 0) return;
      const requestedPosition = currentDropPosition.value;
      const position =
        requestedPosition === 'inside' && (!tree?.value || !config.value?.allowTreeReparent)
          ? 'after'
          : requestedPosition;
      const inserted = insertRecords(removed.data, toRow.original, removed.removed, position);
      if (!inserted.found) return;
      const parentId = position === 'inside' ? toRow.id : toRow.parentId;
      const payload: STableRowOrderChangeEvent<TData> = {
        dataSource: inserted.data,
        fromIndex: primary.index,
        toIndex: targetIndex,
        fromIndices,
        rowKeys: draggedRows.map((row) => decodeRowKey(row.id)),
        targetRowKey: decodeRowKey(toRow.id),
        targetParentKey: parentId ? decodeRowKey(parentId) : null,
        position,
      };

      const beforeDrop = config.value?.beforeDrop;
      if (beforeDrop && (await beforeDrop(payload)) === false) return;

      // await 期间可能启用排序、移除行或替换数据源；提交前按 ID 再次校验。
      if (canReorder?.() === false || getDataSource() !== dataSourceSnapshot) return;
      const latest = resolveDragRows(session.sourceIds);
      if (!latest || !canDragResolvedRows(latest.resolved)) return;
      if (!latest.indexById.has(toRow.id)) return;
      onRowOrderChange?.(payload);
    },
  });

  let clearDragPreview: (() => void) | undefined;
  onBeforeUnmount(() => {
    clearDragPreview?.();
  });

  // 指示线绘制与 rAF / 布局缓存见 useDragDropIndicator。
  const { show: showDropIndicator, clear: clearDropIndicator } = useDragDropIndicator({
    className: 's-table-row-drop-indicator',
    containerSelector: '.s-table-container',
  });

  let cachedDragOverElement: Element | null = null;
  let cachedDragOverRect: DOMRect | null = null;
  let cachedDragOverFrame = -1;

  const resetDragOverRect = () => {
    cachedDragOverElement = null;
    cachedDragOverRect = null;
    cachedDragOverFrame = -1;
  };

  /** 渲染与拖拽开始共用的行权限判定；供整行拖拽展示禁用态。 */
  const canDragRow = (rowIndex: number): boolean => {
    const row = getRows()[rowIndex];
    if (!row || canReorder?.() === false) return false;
    return config.value?.canDrag?.({ record: row.original, index: rowIndex }) !== false;
  };

  const handleRowDragStart = (rowIndex: number, event?: DragEvent): boolean => {
    const visibleRows = getRows();
    const fromRow = visibleRows[rowIndex];
    // 整行拖拽与手柄共用同一套权限判定：排序激活 / canDrag=false 都必须阻止。
    if (!fromRow || !canDragRow(rowIndex)) {
      event?.preventDefault();
      return false;
    }
    resetDragOverRect();
    clearDragPreview?.();
    clearDropIndicator();
    const sourceIds = new Set<string>();
    const allowMultiple = config.value?.multiple === true && !tree?.value;
    if (
      config.value?.multiple &&
      tree?.value &&
      import.meta.env?.DEV &&
      !warnedTreeMultipleConflict
    ) {
      warnedTreeMultipleConflict = true;
      console.warn(
        '[STable] `rowDrag.multiple` 与 `tree` 互斥：树形数据不支持多行块拖拽，已自动降级为单行拖拽。'
      );
    }
    if (allowMultiple && fromRow?.getIsSelected()) {
      for (let index = 0; index < visibleRows.length; index++) {
        const row = visibleRows[index]!;
        if (!row.getIsSelected()) continue;
        // 多选块视为一个整体：任一行无拖拽权限时拒绝整块移动。
        if (config.value?.canDrag?.({ record: row.original, index }) === false) {
          event?.preventDefault();
          return false;
        }
        sourceIds.add(row.id);
      }
    } else if (fromRow) {
      sourceIds.add(fromRow.id);
    }
    dragSession = {
      sourceIds: [...sourceIds],
      primaryId: fromRow.id,
    };
    dragOverRowId = undefined;
    const source = (event?.target as Element | null)?.closest<HTMLElement>('.s-table-row');
    if (event?.dataTransfer && source) {
      event.dataTransfer.effectAllowed = 'move';
      const labels: string[] = [];
      for (const cell of source.querySelectorAll<HTMLElement>(':scope > td[data-column-id]')) {
        if (isInternalColumn(cell.dataset.columnId)) continue;
        const text = cell.textContent?.trim();
        if (text) labels.push(text.slice(0, 100));
        if (labels.length === 2) break;
      }
      clearDragPreview = setNativeDragPreview(event, source, {
        kind: 'row',
        label: labels.join(' · ') || String(decodeRowKey(fromRow.id)),
        count: sourceIds.size,
        ghost: config.value?.ghost?.({ record: fromRow.original, index: rowIndex }),
      });
    }
    dragSourceRowIds.value = sourceIds;
    handleRowDragStartBase(rowIndex);
    return true;
  };

  const handleRowDragOver = (rowIndex: number, event: DragEvent) => {
    if (!isDragging.value) return;
    const rowElement = (event.target as Element | null)?.closest?.<HTMLElement>('.s-table-row');
    // 拖拽块内部的行没有有效落点：清除悬停态，避免块内出现目标高亮。
    const overRowId = rowElement?.getAttribute('data-row-id') ?? undefined;
    const isOverSourceRow =
      overRowId !== undefined
        ? dragSourceRowIds.value.has(overRowId)
        : dragSourceRowIds.value.has(getRows()[rowIndex]?.id ?? '');
    if (isOverSourceRow) {
      dragOverRowId = undefined;
      clearDropIndicator();
      handleRowDragOverBase(-1, event);
      return;
    }
    if (rowElement) {
      dragOverRowId = rowElement.dataset.rowId;
      const frame = Math.floor(event.timeStamp / (1000 / 60));
      if (rowElement !== cachedDragOverElement || frame !== cachedDragOverFrame) {
        cachedDragOverElement = rowElement;
        cachedDragOverFrame = frame;
        cachedDragOverRect = rowElement.getBoundingClientRect();
      }
      const rect = cachedDragOverRect;
      if (!rect) return;
      const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
      currentDropPosition.value =
        config.value?.allowTreeReparent && tree?.value && ratio >= 0.33 && ratio <= 0.67
          ? 'inside'
          : ratio < 0.5
            ? 'before'
            : 'after';
      showDropIndicator(rowElement, rect, currentDropPosition.value);
    } else {
      dragOverRowId = undefined;
      clearDropIndicator();
    }
    handleRowDragOverBase(rowIndex, event);
  };
  const resetDragVisualState = () => {
    clearDragPreview?.();
    clearDragPreview = undefined;
    clearDropIndicator();
    resetDragOverRect();
    currentDropPosition.value = 'after';
    dragSourceRowIds.value = new Set();
    dragSession = undefined;
    dragOverRowId = undefined;
  };

  const handleRowDragEnd = () => {
    clearDragPreview?.();
    clearDragPreview = undefined;
    // Drop 已进入异步 beforeDrop 确认：保持拖拽源高亮与指示线，等确认结束后统一复位。
    if (isConfirmingDrop) return;
    resetDragVisualState();
    handleRowDragEndBase();
  };

  /** Drop 后无论成功、拒绝还是数据过期，都清理本次拖拽块高亮。 */
  const handleRowDrop = async () => {
    isConfirmingDrop = true;
    try {
      await handleRowDropBase();
    } finally {
      isConfirmingDrop = false;
      resetDragVisualState();
      handleRowDragEndBase();
    }
  };

  // 拖拽句柄列定义（视图细节由 presets 持有，hook 只提供交互回调）。
  const dragColumn = computed<ColumnDef<TableFeatures, TData, unknown> | undefined>(() => {
    if (!enabled.value) return undefined;
    return createDragHandleColumn<TData>({
      getCanReorder: () => canReorder?.() !== false,
      getCanDrag: ({ record, index }) => config.value?.canDrag?.({ record, index }) !== false,
      renderDragHandle,
      onDragStart: handleRowDragStart,
    });
  });

  return {
    isDragging,
    dragFromIndex,
    dragOverIndex,
    dragSourceRowIds,
    dropPosition: currentDropPosition,
    rowDragTrigger: computed(() => config.value?.trigger ?? 'handle'),
    dragColumn,
    canDragRow,
    handleRowDragStart,
    handleRowDragOver,
    handleRowDragEnd,
    handleRowDrop,
  };
};
