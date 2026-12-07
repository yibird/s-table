import { nextTick } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import { encodeRowKey } from '../utils';
import type { STableFilterValue, STableInstance, STableRowKey } from '../types';
import type { STableCellRangeApi, STableModel } from '../hooks';
import type { useColumnState } from './useColumnState';
import type { useDataState } from './useDataState';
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
  tableModel: STableModel<TData>;
  cellRange: STableCellRangeApi<TData>;
  view: ReturnType<typeof useView<TData>>;
  pasteCellRange: (text?: string) => Promise<number>;
}): STableInstance<TData> => {
  const { context, dataState, columnState, tableModel, cellRange, view, pasteCellRange } = options;
  const { table, topRows, centerRows, bottomRows } = tableModel;
  const exportApi = useExport({ context, dataState, tableModel });

  return {
    getTanStackTable: () => table,
    getSelectedRowKeys: () => [...dataState.selectedRowKeys.value],
    getSelectedRows: () => [...dataState.selectedRows.value],
    getSelectionIntent: () => {
      const intent = dataState.selectionIntent.value;
      return intent.mode === 'all'
        ? { mode: 'all' as const, excludedRowKeys: [...intent.excludedRowKeys] }
        : { mode: 'include' as const, includedRowKeys: [...intent.includedRowKeys] };
    },
    setSelectionIntent: dataState.setSelectionIntent,
    selectAll: dataState.selectAll,
    clearSelection: dataState.clearSelection,
    clearSort: dataState.clearSort,
    resetSort: dataState.resetSort,
    getSorting: () => dataState.sorting.value.map((item) => ({ ...item })),
    setSorting: dataState.setSorting,
    toggleSort: dataState.toggleSort,
    setFilter: dataState.setFilter,
    setSearch: dataState.setSearch,
    getFilters: () => {
      const snapshot: Record<string, STableFilterValue[]> = {};
      for (const [columnId, values] of dataState.filterState.value) {
        if (values.length > 0) snapshot[columnId] = [...values];
      }
      return snapshot;
    },
    getSearches: () => {
      const snapshot: Record<string, string> = {};
      for (const [columnId, value] of dataState.searchState.value) {
        if (value) snapshot[columnId] = value;
      }
      return snapshot;
    },
    clearFilter: dataState.clearFilter,
    resetFilter: dataState.resetFilter,
    clearSearch: dataState.clearSearch,
    resetSearch: dataState.resetSearch,
    getEditing: () =>
      dataState.editingState.value
        ? { ...dataState.editingState.value, values: { ...dataState.editingState.value.values } }
        : null,
    startCellEdit: dataState.startCellEdit,
    startRowEdit: dataState.startRowEdit,
    setEditValue: dataState.setEditValue,
    commitEdit: dataState.commitEdit,
    cancelEdit: dataState.cancelEdit,
    getDirtyChanges: dataState.patchStore.getDirtyChanges,
    clearDirtyChanges: dataState.patchStore.clearDirtyChanges,
    applyCellPatches: dataState.patchStore.applyCellPatches,
    copyCellRange: cellRange.copyCellRange,
    pasteCellRange,
    toggleRowSelection: (rowKey: STableRowKey, selected?: boolean) => {
      if (!table.getCoreRowModel().rowsById[encodeRowKey(rowKey)]) return;
      if (selected === undefined) dataState.toggleRow(rowKey);
      else if (selected) dataState.selectRow(rowKey);
      else dataState.deselectRow(rowKey);
    },
    getExpandedRowKeys: () => [...dataState.expandedRowKeys.value],
    toggleExpand: dataState.toggleExpand,
    expandRow: dataState.expandRow,
    collapseRow: dataState.collapseRow,
    expandAll: dataState.expandAll,
    collapseAll: dataState.collapseAll,
    getGroupBy: dataState.getGroupBy,
    setGroupBy: dataState.setGroupBy,
    expandAllGroups: dataState.expandAllGroups,
    collapseAllGroups: dataState.collapseAllGroups,
    toggleGroup: dataState.toggleGroup,
    pinRow: dataState.pinRow,
    getPinnedRowKeys: dataState.getPinnedRowKeys,
    scrollToRow: (targetKey: STableRowKey): boolean => {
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
        view.scrollToIndex(index);
        return true;
      };
      const pagination = dataState.tanstackPaginationState.value;
      if (pagination && !isPinnedTarget()) {
        const preIndex = table
          .getPrePaginatedRowModel()
          .rows.findIndex((row) => row.id === targetId);
        if (preIndex >= 0) {
          const targetPageIndex = Math.floor(preIndex / pagination.pageSize);
          if (targetPageIndex !== pagination.pageIndex) {
            dataState.handlePageChange(targetPageIndex + 1);
            nextTick(doScroll);
            return true;
          }
        }
      }
      return doScroll();
    },
    scrollToTop: view.scrollToTop,
    scrollToBottom: view.scrollToEnd,
    scrollToColumn: view.scrollToColumn,
    getScrollPosition: () => {
      const element = view.scrollContainerRef.value;
      return element ? { left: element.scrollLeft, top: element.scrollTop } : { left: 0, top: 0 };
    },
    scrollTo: (position: { left?: number; top?: number; behavior?: ScrollBehavior }) =>
      view.scrollContainerRef.value?.scrollTo?.(position),
    getCellRange: cellRange.getCellRangeSnapshot,
    getCellRanges: cellRange.getCellRanges,
    setCellRange: cellRange.setCellRange,
    addCellRange: cellRange.addCellRange,
    focusCell: cellRange.focusCell,
    clearCellRange: cellRange.clearCellRangeAt,
    getColumnOrder: columnState.getColumnOrder,
    setColumnOrder: columnState.setColumnOrder,
    resetColumnOrder: columnState.resetColumnOrder,
    swapColumns: columnState.swapColumns,
    moveColumn: columnState.moveColumn,
    moveColumnByIndex: columnState.moveColumnByIndex,
    getAllData: () => exportApi.getExportRows('all'),
    getCurrentPageData: () => exportApi.getExportRows('currentPage'),
    getRowByKey: (rowKey: STableRowKey) => {
      const row = table.getCoreRowModel().rowsById[encodeRowKey(rowKey)];
      return row ? dataState.patchStore.resolveRecord(row.id, row.original) : undefined;
    },
    getPagination: () => {
      const total = dataState.paginationState.value.total;
      const pageSize = dataState.currentPageSize.value;
      return {
        current: dataState.currentPage.value,
        pageSize,
        total,
        pageCount:
          dataState.tanstackPageCount.value ??
          (total > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 0),
        enabled: dataState.paginationEnabled.value,
      };
    },
    goToPage: (page: number) => dataState.handlePageChange(page),
    setPageSize: (pageSize: number) =>
      dataState.handlePaginationChange(dataState.currentPage.value, pageSize),
    getColumnSizing: () => ({ ...table.atoms?.columnSizing?.get() }),
    getColumnSize: (columnId: string) => table.getColumn(columnId)?.getSize(),
    setColumnSize: (columnId: string, width: number) => {
      const column = table.getColumn(columnId);
      if (!column || !Number.isFinite(width)) return false;
      const minSize = column.columnDef.minSize ?? 20;
      const maxSize = column.columnDef.maxSize ?? Number.MAX_SAFE_INTEGER;
      const next = Math.min(maxSize, Math.max(minSize, Math.round(width)));
      table.setColumnSizing((current) => ({ ...current, [columnId]: next }));
      return true;
    },
    resetColumnSizing: () => table.resetColumnSizing(),
    ...exportApi,
  };
};
