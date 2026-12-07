import { computed, shallowRef, watch, type ComputedRef, type Ref, type ShallowRef } from 'vue';
import {
  type Cell,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnOrderState,
  type ColumnPinningState,
  type HeaderGroup,
  type Row,
  type RowData,
  type RowSelectionState,
  type ExpandedState,
  type GroupingState,
  type PaginationState,
  type RowPinningState,
  type SortingState,
  type Table,
  type Updater,
  type TableFeatures,
  columnPinningFeature,
  columnOrderingFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  createSortedRowModel,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  columnFilteringFeature,
  createFilteredRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  rowExpandingFeature,
  cellSelectionFeature,
  cellSpanningFeature,
  columnGroupingFeature,
  rowAggregationFeature,
  rowPinningFeature,
  createPaginatedRowModel,
  createExpandedRowModel,
  createGroupedRowModel,
  aggregationFn_sum,
  aggregationFn_min,
  aggregationFn_max,
  aggregationFn_extent,
  aggregationFn_mean,
  aggregationFn_median,
  aggregationFn_unique,
  aggregationFn_uniqueCount,
  aggregationFn_count,
  aggregationFn_first,
  aggregationFn_last,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table';
import type {
  STableCellRangeSelection,
  STableColumn,
  STableColumnResizeEvent,
  STableExpandable,
  STableFilterValue,
  STableProps,
} from '../types';
import type { STableColumnMeta } from '../types/column';
import { createRowIdAllocator, encodeRowKey, isInternalColumn, resolveRowKey } from '../utils';
import { getTreeChildren } from '@zchengfeng/s-table-core';
import { SELECTION_COLUMN_ID } from '../constants';
import { useColumnMetrics } from './column/useColumnMetrics';
import { useResize } from './common/useResize';
import { installPinnedRowsDisplayOrder, useTableAtoms } from '../adapter';

/** 列状态切片：结构化聚合列归一化、固定、排序、隐藏与宽度信息。 */
export interface STableColumnSlice<TData extends RowData> {
  normalizedColumns: Readonly<Ref<ColumnDef<TableFeatures, TData, unknown>[]>>;
  rowModelDependencyToken: Readonly<Ref<readonly unknown[]>>;
  hasCellSpanning: Readonly<Ref<boolean>>;
  columnPinning: Readonly<Ref<ColumnPinningState>>;
  tanstackColumnOrder: Readonly<Ref<ColumnOrderState>>;
  onTanStackColumnOrderChange: (updater: Updater<ColumnOrderState>) => void;
  columnVisibility: Readonly<Ref<Record<string, boolean>>>;
  explicitMinWidth: Readonly<Ref<number>>;
  explicitWidthIds: Readonly<Ref<ReadonlySet<string>>>;
  getColumnById: (id: string) => STableColumn<TData> | undefined;
}

/** 数据状态切片：结构化聚合排序、过滤、分页、选择、展开、分组与固定行。 */
export interface STableDataSlice {
  sortingState: Readonly<Ref<SortingState>>;
  onSortingChange: (updater: Updater<SortingState>) => void;
  columnFiltersState: Readonly<Ref<ColumnFiltersState>>;
  onColumnFiltersChange: (updater: Updater<ColumnFiltersState>) => void;
  filterState: Readonly<Ref<Map<string, STableFilterValue[]>>>;
  searchState: Readonly<Ref<Map<string, string>>>;
  tanstackPaginationState: Readonly<Ref<PaginationState | undefined>>;
  onTanStackPaginationChange: (updater: Updater<PaginationState>) => void;
  tanstackRowCount: Readonly<Ref<number | undefined>>;
  tanstackPageCount: Readonly<Ref<number | undefined>>;
  rowSelectionState: Readonly<Ref<RowSelectionState>>;
  onRowSelectionChange: (updater: Updater<RowSelectionState>) => void;
  tableExpandedState: Readonly<Ref<ExpandedState>>;
  onTableExpandedChange: (updater: Updater<ExpandedState>) => void;
  groupingState: Readonly<Ref<GroupingState>>;
  onGroupingChange: (updater: Updater<GroupingState>) => void;
  groupingActive: Readonly<Ref<boolean>>;
  rowPinningState: Readonly<Ref<RowPinningState>>;
  onRowPinningChange: (updater: Updater<RowPinningState>) => void;
  expandAll: () => void;
  resetPage: () => void;
}

/**
 * `useSTable` 分组入参约束：以语义切片替代 36 项扁平参数，并直接承担
 * TanStack Table 实例初始化、默认展开、排序/过滤页码重置与列宽拖拽。
 */
export interface UseSTableOptions<TData extends RowData> {
  props: Readonly<STableProps<TData>>;
  tableInstance: ShallowRef<Table<TableFeatures, TData> | undefined>;
  dataSource: Readonly<Ref<TData[]>>;
  cellRangeSelection: Readonly<Ref<STableCellRangeSelection | undefined>>;
  expandable: Readonly<Ref<STableExpandable<TData> | undefined>>;
  columns: STableColumnSlice<TData>;
  data: STableDataSlice;
  onColumnResizeStart?: (payload: STableColumnResizeEvent<TData>) => void;
  onColumnResizeEnd?: (payload: STableColumnResizeEvent<TData>) => void;
}

// Feature 集合固定在组件内部：产品能力通过 options 开关，避免实例或全局覆盖核心状态合同。
// columnMeta 为类型槽（runtime 被 TanStack 剥离），使 columnDef.meta 与公开 STableColumnMeta 对齐。
const defaultFeatures = tableFeatures({
  columnVisibilityFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnResizingFeature,
  rowSortingFeature,
  columnFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowExpandingFeature,
  cellSelectionFeature,
  cellSpanningFeature,
  columnGroupingFeature,
  rowAggregationFeature,
  rowPinningFeature,
  columnMeta: {} as STableColumnMeta,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  expandedRowModel: createExpandedRowModel(),
  groupedRowModel: createGroupedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
  aggregationFns: {
    sum: aggregationFn_sum,
    min: aggregationFn_min,
    max: aggregationFn_max,
    extent: aggregationFn_extent,
    mean: aggregationFn_mean,
    median: aggregationFn_median,
    unique: aggregationFn_unique,
    uniqueCount: aggregationFn_uniqueCount,
    count: aggregationFn_count,
    first: aggregationFn_first,
    last: aggregationFn_last,
  },
});

/**
 * 创建并驱动 `STable` 的 TanStack Table 实例，收敛行/列模型、默认展开、
 * 页码联动重置与列宽拖拽状态。
 */
export const useSTable = <TData extends RowData>({
  props,
  tableInstance,
  dataSource: externalDataSource,
  cellRangeSelection,
  expandable,
  columns,
  data,
  onColumnResizeStart,
  onColumnResizeEnd,
}: UseSTableOptions<TData>) => {
  const manualSorting = computed(() => props.manualSorting === true);
  const manualFiltering = computed(() => props.manualFiltering === true);
  const manualPagination = computed(() => props.manualPagination === true);
  const isResizeOnChange = computed(() => props.columnResizeMode === 'onChange');
  // `manualPagination` 只描述分页模式，不应随 pageIndex/pageSize 变化。
  const manualPaginationOption = computed(
    () => !data.tanstackPaginationState.value || manualPagination.value
  );

  // 显式 watch + shallowRef 状态机：仅在真正影响取值、排序、过滤或行标识的配置变化时
  // 才复制顶层数组以失效 TanStack Core Row Model 缓存。
  const tableData = shallowRef<TData[]>([]);
  let previousSource: TData[] | undefined;
  watch(
    [
      () => externalDataSource.value,
      columns.rowModelDependencyToken,
      () => props.rowKey,
      () => props.tree?.getChildren,
      () => props.tree?.childrenColumnName,
    ],
    ([source]) => {
      tableData.value = source !== previousSource ? source : [...source];
      previousSource = source;
    },
    { immediate: true }
  );

  const rowIdAllocator = createRowIdAllocator();
  const canSelectRow = (row: Row<TableFeatures, TData>) =>
    !props.rowSelection?.getCheckboxProps?.(row.original)?.disabled;

  const canSelectCell = (cell: Cell<TableFeatures, TData>): boolean => {
    if (!cellRangeSelection.value) return false;
    return !isInternalColumn(cell.column.id) || cell.column.id === SELECTION_COLUMN_ID;
  };

  // 稳定对象 + getter：切片变化只触发受控 state watcher，避免单次排序/筛选触发双次 setOptions。
  const tableState = {
    get columnPinning() {
      return columns.columnPinning.value;
    },
    get columnOrder() {
      return columns.tanstackColumnOrder.value;
    },
    get columnVisibility() {
      return columns.columnVisibility.value;
    },
    get sorting() {
      return data.sortingState.value;
    },
    get columnFilters() {
      return data.columnFiltersState.value;
    },
    get rowSelection() {
      return data.rowSelectionState.value;
    },
    get expanded() {
      return data.tableExpandedState.value;
    },
    get grouping() {
      return data.groupingState.value;
    },
    get rowPinning() {
      return data.rowPinningState.value;
    },
    get pagination() {
      return data.tanstackPaginationState.value;
    },
  };

  const table = useTable({
    features: defaultFeatures,
    data: tableData,
    get columns() {
      return columns.normalizedColumns.value;
    },
    getRowId: (record: TData, index: number, parentRow?: Row<TableFeatures, TData>) => {
      if (!parentRow && index === 0) rowIdAllocator.resetForBuild(tableData.value);
      else rowIdAllocator.resetIfSourceChanged(tableData.value);
      if (props.rowKey) {
        const publicKey = resolveRowKey(record, index, props.rowKey);
        return rowIdAllocator.alloc(encodeRowKey(publicKey), publicKey);
      }
      const fallbackId = parentRow
        ? `s:__s_table_path__${parentRow.id}/${index}`
        : encodeRowKey(index);
      return rowIdAllocator.alloc(fallbackId);
    },
    getSubRows: (record: TData) => (props.tree ? getTreeChildren(record, props.tree) : undefined),
    state: tableState,
    manualPagination: manualPaginationOption,
    get rowCount() {
      return manualPagination.value ? data.tanstackRowCount.value : undefined;
    },
    get pageCount() {
      return manualPagination.value ? data.tanstackPageCount.value : undefined;
    },
    get manualSorting() {
      return manualSorting.value;
    },
    get manualFiltering() {
      return manualFiltering.value;
    },
    sortDescFirst: false,
    get enableMultiSort() {
      return props.multiSort === true;
    },
    autoResetPageIndex: false,
    onRowSelectionChange: data.onRowSelectionChange,
    onExpandedChange: data.onTableExpandedChange,
    onColumnOrderChange: columns.onTanStackColumnOrderChange,
    onSortingChange: data.onSortingChange,
    onColumnFiltersChange: data.onColumnFiltersChange,
    onPaginationChange: data.onTanStackPaginationChange,
    onGroupingChange: data.onGroupingChange,
    onRowPinningChange: data.onRowPinningChange,
    groupedColumnMode: false,
    keepPinnedRows: true,
    get enableRowSelection() {
      return props.rowSelection ? canSelectRow : false;
    },
    get enableMultiRowSelection() {
      return props.rowSelection?.type !== 'radio';
    },
    get enableSubRowSelection() {
      return props.rowSelection?.checkStrictly === false;
    },
    enableCellSelection: canSelectCell,
    get enableCellRangeSelection() {
      return !!cellRangeSelection.value;
    },
    get enableMultiCellRangeSelection() {
      const config = cellRangeSelection.value;
      return !!config && config.multi !== false;
    },
    get enableCellSelectionDrag() {
      return !!cellRangeSelection.value;
    },
    get enableCellSpanning() {
      return columns.hasCellSpanning.value;
    },
    getRowCanExpand: (row) => {
      if (row.getIsGrouped()) return true;
      if (expandable.value?.isRowExpandable?.(row.original) === false) return false;
      return Boolean(props.expandable) || (Boolean(props.tree) && row.subRows.length > 0);
    },
    get manualExpanding() {
      return !props.tree && !data.groupingActive.value;
    },
    autoResetExpanded: false,
    autoResetCellSelection: false,
    enableColumnPinning: true,
    get columnResizeMode() {
      return props.columnResizeMode;
    },
  });

  tableInstance.value = table;

  // 默认展开全部行：异步首批数据到达时完成一次初始化，并同步一次公开 state 兼容 SSR。
  let defaultExpandAllApplied = false;
  watch(
    [
      () => props.defaultExpandAllRows,
      () => props.expandedRowKeys,
      () => externalDataSource.value.length,
      () => tableInstance.value,
    ],
    ([enabled, controlledKeys, rowCount, currentTable]) => {
      if (defaultExpandAllApplied || !enabled || !currentTable) return;
      if (controlledKeys !== undefined) {
        defaultExpandAllApplied = true;
        return;
      }
      if (rowCount === 0) return;
      data.expandAll();
      currentTable.setOptions((previous) => ({
        ...previous,
        state: { ...previous.state, expanded: data.tableExpandedState.value },
      }));
      defaultExpandAllApplied = true;
    },
    { immediate: true }
  );

  // 客户端排序 / 过滤变化时自动回到第 1 页。
  watch(data.sortingState, () => {
    if (!manualSorting.value && !manualPagination.value) data.resetPage();
  });
  watch([() => data.filterState.value, () => data.searchState.value], () => {
    if (!manualFiltering.value && !manualPagination.value) data.resetPage();
  });

  const atomBridge = useTableAtoms(table);
  const columnResizingState = atomBridge.columnResizing;
  const shouldRafSyncSizing = computed(
    () => isResizeOnChange.value && Boolean(columnResizingState.value?.isResizingColumn)
  );

  const headerGroups = computed(() => table.getHeaderGroups()) as ComputedRef<
    HeaderGroup<TableFeatures, TData>[]
  >;
  const unpinnedRows = computed(() => table.getRowModel().rows) as ComputedRef<
    Row<TableFeatures, TData>[]
  >;
  const pinningActive = computed(
    () => data.rowPinningState.value.top.length > 0 || data.rowPinningState.value.bottom.length > 0
  );
  const topRows = computed(() => (pinningActive.value ? table.getTopRows() : []));
  const centerRows = computed(() =>
    pinningActive.value ? table.getCenterRows() : unpinnedRows.value
  );
  const bottomRows = computed(() => (pinningActive.value ? table.getBottomRows() : []));
  const rows = computed(() =>
    pinningActive.value
      ? [...topRows.value, ...centerRows.value, ...bottomRows.value]
      : unpinnedRows.value
  );
  installPinnedRowsDisplayOrder({ table, rows, enabled: pinningActive });

  const { visibleLeafColumns, visibleLeafColumnById, tableStyle, fixedColumnStyles } =
    useColumnMetrics<TData>({
      table,
      columnSizing: atomBridge.columnSizing,
      explicitWidthIds: columns.explicitWidthIds,
      explicitMinWidth: columns.explicitMinWidth,
      getVirtual: () => props.virtual,
      shouldRafSyncSizing,
    });

  const visibleColumnIds = computed<string[]>((previous) => {
    const visible = visibleLeafColumns.value;
    if (
      previous?.length === visible.length &&
      visible.every((column, index) => column.id === previous[index])
    ) {
      return previous;
    }
    return visible.map((column) => column.id);
  });

  const { isColumnResizing } = useResize<TData>({
    onResizeStart: (payload) => onColumnResizeStart?.(payload),
    onResizeEnd: (payload) => onColumnResizeEnd?.(payload),
    table,
    columnResizingState,
    getColumnById: columns.getColumnById,
  });

  return {
    table,
    cellSelectionState: atomBridge.cellSelection,
    columnResizingState,
    headerGroups,
    rows,
    topRows,
    centerRows,
    bottomRows,
    visibleLeafColumns,
    visibleLeafColumnById,
    tableStyle,
    fixedColumnStyles,
    visibleColumnIds,
    isColumnResizing,
  };
};

export type STableModel<TData extends RowData> = ReturnType<typeof useSTable<TData>>;
