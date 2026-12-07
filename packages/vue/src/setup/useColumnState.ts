import { computed, type Ref } from 'vue';
import type { ColumnDef, Row, RowData, TableFeatures } from '@tanstack/vue-table';
import { useColumnDrag, useColumns, useRowDrag, useSeq } from '../hooks';
import { EXPAND_COLUMN_ID, SELECTION_COLUMN_ID } from '../constants';
import type { useDataState } from './useDataState';
import type { STableSetupContext } from './types';

/**
 * 列模型状态：列拖拽、行拖拽句柄列、序号列、注入列与列归一化。
 */
export const useColumnState = <TData extends RowData>(
  context: STableSetupContext<TData>,
  dataState: ReturnType<typeof useDataState<TData>>,
  options: {
    getRows: () => Row<TableFeatures, TData>[];
    columnRevision?: Readonly<Ref<number>>;
  }
) => {
  const {
    columns,
    tree,
    dataSource,
    columnDrag,
    rowDragEnabled,
    rowDragConfig,
    resolvedLocale,
    seq,
    slots,
    emit,
    expandable,
  } = context;

  const colDrag = useColumnDrag<TData>({
    columns,
    leafColumnIds: dataState.leafColumnIds,
    columnDrag,
    onColumnOrderChange: (payload) => emit('columnOrderChange', payload),
  });

  const rowDrag = useRowDrag<TData>({
    enabled: rowDragEnabled,
    config: rowDragConfig,
    tree,
    getDataSource: () => dataSource.value,
    getRows: options.getRows,
    canReorder: () =>
      dataState.sortingState.value.length === 0 &&
      !dataState.groupingActive.value &&
      dataState.rowPinningState.value.top.length === 0 &&
      dataState.rowPinningState.value.bottom.length === 0,
    onRowOrderChange: (payload) => {
      emit('update:dataSource', payload.dataSource);
      emit('rowOrderChange', payload);
    },
    renderDragHandle: slots.rowDragHandle ? (scope) => slots.rowDragHandle!(scope) : undefined,
  });

  const { seqColumn } = useSeq<TData>({
    seq,
    currentPage: dataState.currentPage,
    currentPageSize: dataState.currentPageSize,
    paginationEnabled: dataState.paginationEnabled,
    defaultTitle: computed(() => resolvedLocale.value.table.sequence),
  });

  const composedInternalColumns = computed<ColumnDef<TableFeatures, TData, unknown>[]>(() => {
    const extraCols: ColumnDef<TableFeatures, TData, unknown>[] = [];
    if (rowDrag.dragColumn.value) extraCols.push(rowDrag.dragColumn.value);
    if (dataState.selectionColumn.value) extraCols.push(dataState.selectionColumn.value);
    if (dataState.treeColumn.value) extraCols.push(dataState.treeColumn.value);
    if (dataState.expandColumn.value) extraCols.push(dataState.expandColumn.value);
    if (seqColumn.value) extraCols.push(seqColumn.value);
    return extraCols.map((column) => ({
      ...column,
      enableCellSelection: column.id === SELECTION_COLUMN_ID,
    }));
  });

  const tanstackColumnOrder = computed(() => {
    const userOrder = colDrag.columnOrder.value;
    const userIds = new Set(userOrder);
    const internalLeafIds = composedInternalColumns.value.flatMap((column) =>
      column.id ? [column.id] : []
    );

    const expandIndex = expandable.value?.expandIconColumnIndex;
    if (
      typeof expandIndex === 'number' &&
      Number.isFinite(expandIndex) &&
      internalLeafIds.includes(EXPAND_COLUMN_ID)
    ) {
      const internalOthers = internalLeafIds.filter((id) => id !== EXPAND_COLUMN_ID);
      const userLeafIds = dataState.leafColumnIds.value;
      const userLeafIdSet = new Set(userLeafIds);
      const orderedUserIds: string[] = [];
      const seenUserIds = new Set<string>();
      for (const id of userOrder) {
        if (!seenUserIds.has(id) && userLeafIdSet.has(id)) {
          seenUserIds.add(id);
          orderedUserIds.push(id);
        }
      }
      for (const id of userLeafIds) {
        if (!seenUserIds.has(id)) {
          seenUserIds.add(id);
          orderedUserIds.push(id);
        }
      }
      const insertAt = Math.max(0, Math.min(Math.trunc(expandIndex), orderedUserIds.length));
      orderedUserIds.splice(insertAt, 0, EXPAND_COLUMN_ID);
      return [...internalOthers, ...orderedUserIds];
    }

    const allLeafIds = [...internalLeafIds, ...dataState.leafColumnIds.value];
    const allLeafIdSet = new Set(allLeafIds);
    const nextOrder: string[] = [];
    for (const id of allLeafIds) if (!userIds.has(id)) nextOrder.push(id);
    for (const id of userOrder) if (allLeafIdSet.has(id)) nextOrder.push(id);
    return nextOrder;
  });

  const normalized = useColumns<TData>({
    columns,
    columnMap: dataState.columnMap,
    revision: options.columnRevision,
    internalColumns: composedInternalColumns,
  });

  return {
    // 列拖拽
    isColumnDragging: colDrag.isDragging,
    dragColumnFromIndex: colDrag.dragFromIndex,
    dragColumnOverIndex: colDrag.dragOverIndex,
    columnOrder: colDrag.columnOrder,
    onTanStackColumnOrderChange: colDrag.onTanStackColumnOrderChange,
    handleColumnDragStart: colDrag.handleColumnDragStart,
    handleColumnDragOver: colDrag.handleColumnDragOver,
    handleColumnDragEnd: colDrag.handleColumnDragEnd,
    handleColumnOrderDrop: colDrag.handleColumnDrop,
    getColumnOrder: colDrag.getColumnOrder,
    setColumnOrder: colDrag.setColumnOrder,
    resetColumnOrder: colDrag.resetColumnOrder,
    swapColumns: colDrag.swapColumns,
    moveColumn: colDrag.moveColumn,
    moveColumnByIndex: colDrag.moveColumnByIndex,
    // 行拖拽
    isRowDragging: rowDrag.isDragging,
    dragRowFromIndex: rowDrag.dragFromIndex,
    dragRowOverIndex: rowDrag.dragOverIndex,
    dragRowSourceIds: rowDrag.dragSourceRowIds,
    dragRowDropPosition: rowDrag.dropPosition,
    dragHandleColumn: rowDrag.dragColumn,
    rowDragTrigger: rowDrag.rowDragTrigger,
    canDragRow: rowDrag.canDragRow,
    handleRowDragStart: rowDrag.handleRowDragStart,
    handleRowDragOver: rowDrag.handleRowDragOver,
    handleRowDragEnd: rowDrag.handleRowDragEnd,
    handleRowDrop: rowDrag.handleRowDrop,
    // 序号 / 注入列 / 归一化
    seqColumn,
    composedInternalColumns,
    tanstackColumnOrder,
    ...normalized,
  };
};
