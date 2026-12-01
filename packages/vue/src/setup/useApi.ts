import { nextTick } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import { encodeRowKey, resolveRowKey } from '../utils';
import type { STableFilterValue, STableInstance, STableRowKey } from '../types';
import type { useCellRangeBridge } from './useCellRangeBridge';
import type { useColumnState } from './useColumnState';
import type { useDataState } from './useDataState';
import type { useTableModel } from './useTableModel';
import type { useView } from './useView';
import type { STableSetupContext } from './types';
import { useExport } from './useExport';

/**
 * 实例 API：把各模块能力收敛为 `defineExpose` 使用的对象。
 *
 * 查询类接口一律返回快照，避免调用方修改内部响应式对象。
 */
export const useApi = <TData extends RowData>(options: {
  context: STableSetupContext<TData>;
  dataState: ReturnType<typeof useDataState<TData>>;
  columnState: ReturnType<typeof useColumnState<TData>>;
  tableModel: ReturnType<typeof useTableModel<TData>>;
  cellRange: ReturnType<typeof useCellRangeBridge<TData>>;
  view: ReturnType<typeof useView<TData>>;
}): STableInstance<TData> => {
  const { context, dataState, columnState, tableModel, cellRange, view } = options;
  const { rowKey, dataSource } = context;
  const {
    selectedRowKeys,
    selectedRows,
    selectionIntent,
    setSelectionIntent,
    selectAll,
    clearSelection,
    toggleRow,
    selectRow,
    deselectRow,
    sorting,
    setSorting,
    clearSort,
    resetSort,
    toggleSort,
    setFilter,
    setSearch,
    filterState,
    searchState,
    clearFilter,
    resetFilter,
    clearSearch,
    resetSearch,
    editingState,
    startCellEdit,
    startRowEdit,
    setEditValue,
    commitEdit,
    cancelEdit,
    expandedRowKeys,
    toggleExpand,
    expandRow,
    collapseRow,
    expandAll,
    collapseAll,
    getGroupBy,
    setGroupBy,
    expandAllGroups,
    collapseAllGroups,
    toggleGroup,
    pinRow,
    getPinnedRowKeys,
    tanstackPaginationState,
    currentPage,
    currentPageSize,
    paginationState,
    tanstackPageCount,
    paginationEnabled,
    handlePageChange,
    handlePaginationChange,
  } = dataState;
  const { table, topRows, centerRows, bottomRows } = tableModel;
  const exportApi = useExport({ context, dataState, tableModel });
  const { getExportRows } = exportApi;
  const {
    getCellRangeSnapshot,
    getCellRanges,
    setCellRange,
    addCellRange,
    clearCellRangeAt,
    focusCell,
    copyCellRange,
  } = cellRange;
  const { scrollToIndex, scrollToTop, scrollToEnd, scrollToColumn, scrollContainerRef } = view;
  const {
    getColumnOrder,
    setColumnOrder,
    resetColumnOrder,
    swapColumns,
    moveColumn,
    moveColumnByIndex,
  } = columnState;

  const getSelectionIntentSnapshot = () => {
    const intent = selectionIntent.value;
    return intent.mode === 'all'
      ? { mode: 'all' as const, excludedRowKeys: [...intent.excludedRowKeys] }
      : { mode: 'include' as const, includedRowKeys: [...intent.includedRowKeys] };
  };

  // 暴露行选择相关方法供外部通过 ref 调用
  const api = {
    getTanStackTable: () => table,
    // 实例查询统一返回快照，避免调用方修改 computed 缓存或受控 props 数组。
    getSelectedRowKeys: () => [...selectedRowKeys.value],
    getSelectedRows: () => [...selectedRows.value],
    getSelectionIntent: getSelectionIntentSnapshot,
    setSelectionIntent,
    selectAll,
    clearSelection,
    clearSort,
    resetSort,
    getSorting: () => sorting.value.map((item) => ({ ...item })),
    setSorting,
    toggleSort,
    setFilter,
    setSearch,
    getFilters: () => {
      const snapshot: Record<string, STableFilterValue[]> = {};
      for (const [columnId, values] of filterState.value) {
        if (values.length > 0) snapshot[columnId] = [...values];
      }
      return snapshot;
    },
    getSearch: () => {
      const snapshot: Record<string, string> = {};
      for (const [columnId, value] of searchState.value) {
        if (value) snapshot[columnId] = value;
      }
      return snapshot;
    },
    clearFilter,
    resetFilter,
    clearSearch,
    resetSearch,
    getEditing: () =>
      editingState.value
        ? { ...editingState.value, values: { ...editingState.value.values } }
        : null,
    startCellEdit,
    startRowEdit,
    setEditValue,
    commitEdit,
    cancelEdit,
    copyCellRange,
    toggleRowSelection: (row: TData, selected?: boolean) => {
      const keyConfig = rowKey.value;
      let key: STableRowKey;
      if (keyConfig) {
        key = resolveRowKey(row, 0, keyConfig);
        // 稳定 rowKey 场景直接复用 TanStack 的 O(1) 行索引，并校验记录身份仍属于当前表格。
        if (table.getCoreRowModel().rowsById[encodeRowKey(key)]?.original !== row) return;
      } else {
        const index = dataSource.value.indexOf(row);
        if (index === -1) return;
        key = index;
      }
      if (selected === undefined) {
        toggleRow(key);
      } else if (selected) {
        selectRow(key);
      } else {
        deselectRow(key);
      }
    },
    // 展开相关方法
    getExpandedRowKeys: () => [...expandedRowKeys.value],
    toggleExpand,
    expandRow,
    collapseRow,
    expandAll,
    collapseAll,
    getGroupBy,
    setGroupBy,
    expandAllGroups,
    collapseAllGroups,
    toggleGroup,
    pinRow,
    getPinnedRowKeys,
    // 虚拟滚动相关方法
    scrollToRow: (targetKey: STableRowKey): boolean => {
      // 虚拟器和 data-index 都以 centerRows 为坐标；顶/底固定行 sticky 常驻，不能再按
      // 全表 displayIndex 换算，否则 pin 两行后会把目标滚到错误的中间行。
      const targetId = encodeRowKey(targetKey);
      if (
        !table.getPrePaginatedRowModel().rowsById[targetId] &&
        !table.getCoreRowModel().rowsById[targetId]
      ) {
        return false;
      }

      const isPinnedTarget = () =>
        topRows.value.some((row) => row.id === targetId) ||
        bottomRows.value.some((row) => row.id === targetId);

      const doScroll = (): boolean => {
        if (isPinnedTarget()) return true;
        const index = centerRows.value.findIndex((row) => row.id === targetId);
        if (index < 0) return false;
        scrollToIndex(index);
        return true;
      };

      const pagination = tanstackPaginationState.value;
      if (pagination && !isPinnedTarget()) {
        const preIndex = table
          .getPrePaginatedRowModel()
          .rows.findIndex((row) => row.id === targetId);
        if (preIndex >= 0) {
          const targetPageIndex = Math.floor(preIndex / pagination.pageSize);
          if (targetPageIndex !== pagination.pageIndex) {
            handlePageChange(targetPageIndex + 1);
            nextTick(doScroll);
            return true;
          }
        }
      }
      return doScroll();
    },
    scrollToTop,
    scrollToBottom: scrollToEnd,
    scrollToColumn,
    getScrollPosition: () => {
      const element = scrollContainerRef.value;
      return element ? { left: element.scrollLeft, top: element.scrollTop } : { left: 0, top: 0 };
    },
    scrollTo: (position: { left?: number; top?: number; behavior?: ScrollBehavior }) =>
      scrollContainerRef.value?.scrollTo?.(position),
    // 框选相关方法
    getCellRange: getCellRangeSnapshot,
    getCellRanges,
    setCellRange,
    addCellRange,
    focusCell,
    clearCellRange: clearCellRangeAt,
    // 列顺序方法直接复用 TanStack columnOrderingFeature 的状态入口。
    getColumnOrder,
    setColumnOrder,
    resetColumnOrder,
    swapColumns,
    moveColumn,
    moveColumnByIndex,
    // 数据快照：供自定义导出 / 工作簿工具库直接消费。
    getAllData: () => getExportRows('all'),
    getCurrentPageData: () => getExportRows('currentPage'),
    getRowByKey: (rowKey: STableRowKey) =>
      table.getCoreRowModel().rowsById[encodeRowKey(rowKey)]?.original,
    // 分页：所有修改都走 pagination.onChange 单一入口，受控模式下只通知不回填。
    getPagination: () => {
      const total = paginationState.value.total;
      const pageSize = currentPageSize.value;
      return {
        current: currentPage.value,
        pageSize,
        total,
        pageCount:
          tanstackPageCount.value ?? (total > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 0),
        enabled: paginationEnabled.value,
      };
    },
    goToPage: (page: number) => handlePageChange(page),
    setPageSize: (pageSize: number) => handlePaginationChange(currentPage.value, pageSize),
    // 列宽：直接消费 TanStack columnSizingFeature，受控列宽仍以列定义的 width 为基础。
    getColumnSizing: () => ({ ...table.atoms?.columnSizing?.get() }),
    getColumnWidth: (columnId: string) => table.getColumn(columnId)?.getSize(),
    setColumnSizing: (columnId: string, width: number) => {
      const column = table.getColumn(columnId);
      if (!column || !Number.isFinite(width)) return false;
      const minSize = column.columnDef.minSize ?? 20;
      const maxSize = column.columnDef.maxSize ?? Number.MAX_SAFE_INTEGER;
      const next = Math.min(maxSize, Math.max(minSize, Math.round(width)));
      table.setColumnSizing((current) => ({ ...current, [columnId]: next }));
      return true;
    },
    resetColumnSizing: () => table.resetColumnSizing(),
    // 导出
    ...exportApi,
  } satisfies STableInstance<TData>;

  return api;
};
