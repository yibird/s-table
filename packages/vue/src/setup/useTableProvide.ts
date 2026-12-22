import { provide, toRef, type InjectionKey, type Ref } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import { SizeContextKey } from '../context/size';
import {
  TableBodyContextKey,
  TableHeaderContextKey,
  TablePresentationContextKey,
  type TableBodyContext,
} from '../context/table';
import type { STableCellRangeApi, STableModel } from '../hooks';
import type { BodyEventDispatcher, STableColumn } from '../types';
import type { ResolvedDragAnimation } from '../utils/dragAnimation';
import type { STableSetupContext } from './types';
import type { useColumnState } from './useColumnState';
import type { useDataState } from './useDataState';
import type { useSpreadsheetEditing } from './useSpreadsheetEditing';

type ColumnState<TData extends RowData> = ReturnType<typeof useColumnState<TData>>;
type TableModel<TData extends RowData> = STableModel<TData>;
type CellRangeState<TData extends RowData> = STableCellRangeApi<TData>;
type DataState<TData extends RowData> = ReturnType<typeof useDataState<TData>>;
type SpreadsheetEditing<TData extends RowData> = ReturnType<typeof useSpreadsheetEditing<TData>>;

/**
 * 组件级 provide 聚合：表头 / 表体 / 呈现层共享的能力在此一次性注入，
 * 消除 STable.vue → Body 之间 20+ 配置/回调 props 与 11 个事件转发。
 */
export const useTableProvide = <TData extends RowData>(options: {
  context: STableSetupContext<TData>;
  emit: STableSetupContext<TData>['emit'];
  dataState: DataState<TData>;
  columnState: ColumnState<TData>;
  tableModel: TableModel<TData>;
  cellRangeState: CellRangeState<TData>;
  spreadsheetEditing: SpreadsheetEditing<TData>;
  animateRowDrag: Readonly<Ref<ResolvedDragAnimation>>;
  ignoreCellKey: Readonly<Ref<boolean | undefined>>;
  onBodyEvent: BodyEventDispatcher<TData>;
  resolvePopupContainer: (trigger: HTMLElement) => HTMLElement;
}) => {
  const {
    context,
    emit,
    dataState,
    columnState,
    tableModel,
    cellRangeState,
    spreadsheetEditing,
    animateRowDrag,
    ignoreCellKey,
    onBodyEvent,
  } = options;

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
    tableRootRef: context.rootRef,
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

  provide(TableBodyContextKey as InjectionKey<TableBodyContext<TData>>, {
    // 拖拽
    dragRowFromIndex: columnState.dragRowFromIndex,
    dragRowOverIndex: columnState.dragRowOverIndex,
    dragRowSourceIds: columnState.dragRowSourceIds,
    dragRowDropPosition: columnState.dragRowDropPosition,
    rowDragTrigger: columnState.rowDragTrigger,
    animateRowDrag,
    canRowDrag: columnState.canDragRow,
    onRowDragStart: columnState.handleRowDragStart,
    onRowDragOver: columnState.handleRowDragOver,
    onRowDragEnd: columnState.handleRowDragEnd,
    onRowDrop: columnState.handleRowDrop,
    // 框选
    cellRange: cellRangeState.cellRange,
    cellSelectionRanges: cellRangeState.cellSelectionRanges,
    isCellRangeDragging: cellRangeState.isCellRangeDragging,
    onCellRangeMousedown: cellRangeState.handleCellMouseDown,
    onCellRangeMouseenter: cellRangeState.handleCellMouseEnter,
    onCellRangeFocus: cellRangeState.handleCellFocus,
    onCellRangeContextMenu: cellRangeState.handleCellContextMenu,
    onCellRangeSelectAll: cellRangeState.selectAllCellRange,
    onCellRangeMove: cellRangeState.moveCellRange,
    onCellRangeExtend: cellRangeState.extendCellRange,
    onCellRangeExtendToEdge: cellRangeState.extendCellRangeToEdge,
    onCellRangeClear: () => cellRangeState.clearCellRangeAt(),
    cellRangeEnabled: toRef(() => context.cellRangeSelection.value !== undefined),
    getFocusedCell: () => cellRangeState.focusedCell.value,
    // 渲染配置与缓存 token
    treeIndentSize: context.treeIndentSize,
    cellRenderToken: columnState.cellRenderToken,
    dataSourceToken: context.dataSource,
    rowClassName: toRef(() => context.props.rowClassName),
    rowStyle: toRef(() => context.props.rowStyle),
    customRow: toRef(() => context.props.customRow),
    customCell: toRef(() => context.props.customCell),
    ignoreCellKey,
    keyboardNavigation: toRef(() => context.props.keyboardNavigation !== false),
    fixedHeader: toRef(() => context.props.fixedHeader !== false),
    isRowSelected: dataState.isRowSelected,
    // 键盘导航与编辑委托
    onNavigateCell: spreadsheetEditing.navigateCell,
    onTabNavigate: spreadsheetEditing.navigateTab,
    onStartKeyboardEdit: spreadsheetEditing.handleStartKeyboardEdit,
    onClearKeyboardEdit: spreadsheetEditing.handleClearKeyboardEdit,
    // 行 / 单元格事件统一分发
    onBodyEvent,
  });
};
