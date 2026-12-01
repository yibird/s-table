import { provide, toRef } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import { SizeContextKey } from '../context/size';
import {
  TableBodyContextKey,
  TableHeaderContextKey,
  TablePresentationContextKey,
} from '../context/table';
import type { STableColumn } from '../types';
import type { STableSetupContext } from './types';
import type { useColumnState } from './useColumnState';
import type { useTableModel } from './useTableModel';
import type { useCellRangeBridge } from './useCellRangeBridge';
import type { useDataState } from './useDataState';

type ColumnState<TData extends RowData> = ReturnType<typeof useColumnState<TData>>;
type TableModel<TData extends RowData> = ReturnType<typeof useTableModel<TData>>;
type CellRangeState<TData extends RowData> = ReturnType<typeof useCellRangeBridge<TData>>;
type DataState<TData extends RowData> = ReturnType<typeof useDataState<TData>>;

/**
 * 组件级 provide 聚合：表头 / 表体 / 呈现层共享的能力在此一次性注入。
 *
 * 拆出后 STable.vue 只负责编排 setup 顺序，注入契约集中在一处，便于核对键与实现。
 */
export const useTableProvide = <TData extends RowData>(options: {
  context: STableSetupContext<TData>;
  emit: STableSetupContext<TData>['emit'];
  dataState: DataState<TData>;
  columnState: ColumnState<TData>;
  tableModel: TableModel<TData>;
  cellRangeState: CellRangeState<TData>;
  resolvePopupContainer: (trigger: HTMLElement) => HTMLElement;
}) => {
  const { context, emit, dataState, columnState, tableModel, cellRangeState } = options;

  /** 列拖拽开始前的权限判断；未配置 `canDrag` 时默认允许。 */
  const canColumnDrag = (column: STableColumn<any>, columnIndex: number) =>
    context.columnDrag.value?.canDrag?.({
      column: column as STableColumn<TData>,
      columnId: column.id ?? '',
      index: columnIndex,
    }) !== false;

  provide(SizeContextKey, context.size);

  provide(TablePresentationContextKey, {
    styles: context.styles,
    classes: context.classes,
    getColumnById: (columnId: string) => columnState.getColumnById(columnId),
    fixedColumnStyles: tableModel.fixedColumnStyles,
    getPopupContainer: options.resolvePopupContainer,
    getCustomHeaderCell: (column) =>
      context.props.customHeaderCell?.(column as STableColumn<TData>),
    getColumnDragGhost: (column, index) =>
      context.columnDrag.value?.ghost?.({
        column: column as STableColumn<TData>,
        columnId: column.id ?? '',
        index,
      }),
  });

  provide(TableHeaderContextKey, {
    filterState: dataState.filterState,
    searchState: dataState.searchState,
    onToggleSort: dataState.toggleSort,
    onSetFilter: dataState.setFilter,
    onClearFilter: dataState.clearFilterByColumn,
    onSetSearch: dataState.setSearch,
    onClearSearch: dataState.clearSearchByColumn,
    columnOrder: columnState.columnOrder,
    dragColumnFromIndex: columnState.dragColumnFromIndex,
    dragColumnOverIndex: columnState.dragColumnOverIndex,
    onColumnDragStart: columnState.handleColumnDragStart,
    onColumnDragOver: columnState.handleColumnDragOver,
    onColumnDragEnd: columnState.handleColumnDragEnd,
    onColumnDrop: columnState.handleColumnOrderDrop,
    animateColumnDrag: context.animateColumnDrag,
    canColumnDrag,
    filterDropdownOpenKeys: toRef(() => context.props.filterDropdownOpenKeys),
    onFilterDropdownOpenChange: (columnId, open) =>
      emit('filterDropdownOpenChange', columnId, open),
  });

  provide(TableBodyContextKey, {
    dragRowFromIndex: columnState.dragRowFromIndex,
    dragRowOverIndex: columnState.dragRowOverIndex,
    dragRowSourceIds: columnState.dragRowSourceIds,
    dragRowDropPosition: columnState.dragRowDropPosition,
    onRowDragOver: columnState.handleRowDragOver,
    onRowDragEnd: columnState.handleRowDragEnd,
    onRowDrop: columnState.handleRowDrop,
    // 框选
    cellRange: cellRangeState.cellRange,
    isCellRangeDragging: cellRangeState.isCellRangeDragging,
    onCellRangeMousedown: cellRangeState.handleCellMouseDown,
    onCellRangeMouseenter: cellRangeState.handleCellMouseEnter,
    onCellRangeSelectAll: cellRangeState.selectAllCellRange,
    onCellRangeMove: cellRangeState.moveCellRange,
    onCellRangeExtend: cellRangeState.extendCellRange,
    onCellRangeExtendToEdge: cellRangeState.extendCellRangeToEdge,
    onCellRangeClear: () => cellRangeState.clearCellRangeAt(),
    cellRangeEnabled: toRef(() => context.cellRangeSelection.value !== undefined),
    getFocusedCell: () => cellRangeState.focusedCell.value,
  });
};
