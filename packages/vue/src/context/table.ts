import { inject, type CSSProperties, type InjectionKey, type Ref } from 'vue';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type { STableFixedColumnStyle } from '../utils/columnMetrics';
import type { ResolvedDragAnimation } from '../utils/dragAnimation';
import type {
  BodyEventDispatcher,
  STableCellRange,
  STableClasses,
  STableColumn,
  STableDropPosition,
  STableStyles,
} from '../types';

type FilterValue = string | number | boolean;

/** 展示层共享依赖：样式、列查询和固定列布局。 */
export interface TablePresentationContext<TData extends RowData = RowData> {
  styles: Readonly<Ref<STableStyles | undefined>>;
  classes: Readonly<Ref<STableClasses | undefined>>;
  getColumnById: (columnId: string) => STableColumn<TData> | undefined;
  fixedColumnStyles: Readonly<Ref<Map<string, STableFixedColumnStyle>>>;
  /** 解析浮层挂载容器；始终返回有效节点（默认 body）。 */
  getPopupContainer: (triggerNode: HTMLElement) => HTMLElement;
  /** 表格根节点 ref；供单元格校验气泡等局部浮层挂载，脱离虚拟行裁剪且保留实例变量继承。 */
  tableRootRef?: Readonly<Ref<HTMLElement | null>>;
  /** customHeaderCell 解析器。 */
  getCustomHeaderCell?: (column: STableColumn<any>) => Record<string, unknown> | undefined;
  /** 列拖拽自定义预览解析器。 */
  getColumnDragGhost?: (
    column: STableColumn<any>,
    index: number
  ) => import('vue').VNodeChild | HTMLElement | null | undefined;
}

/** 表头只消费排序/筛选和列拖拽状态。 */
export interface TableHeaderContext {
  filterState: Readonly<Ref<Map<string, FilterValue[]>>>;
  searchState: Readonly<Ref<Map<string, string>>>;
  onToggleSort: (columnId: string, multi?: boolean) => void;
  onSetFilter: (columnId: string, values: FilterValue[]) => void;
  onClearFilter: (columnId: string) => void;
  onSetSearch: (columnId: string, value: string) => void;
  onClearSearch: (columnId: string) => void;
  columnOrder: Readonly<Ref<string[]>>;
  dragColumnFromIndex: Readonly<Ref<number | undefined>>;
  dragColumnOverIndex: Readonly<Ref<number | undefined>>;
  onColumnDragStart: (columnIndex: number) => void;
  onColumnDragOver: (columnIndex: number, event: DragEvent) => void;
  onColumnDragEnd: () => void;
  onColumnDrop: () => void | Promise<void>;
  animateColumnDrag: Readonly<Ref<import('../utils/dragAnimation').ResolvedDragAnimation>>;
  /** 列拖拽开始前的权限判断；返回 false 阻止该列拖拽。 */
  canColumnDrag: (column: STableColumn<any>, columnIndex: number) => boolean;
  /** 受控筛选面板打开列集合；undefined 表示由各面板内部维护。 */
  filterDropdownOpenKeys: Readonly<Ref<string[] | undefined>>;
  /** 筛选面板请求切换打开状态（受控与内部模式都会派发）。 */
  onFilterDropdownOpenChange: (columnId: string, open: boolean) => void;
}

/** 表体共享上下文：拖拽、框选、行/格配置、键盘交互与事件分发。 */
export interface TableBodyContext<TData extends RowData = RowData> {
  // 拖拽
  dragRowFromIndex: Readonly<Ref<number>>;
  dragRowOverIndex: Readonly<Ref<number>>;
  /** 本次拖拽实际移动的行 id（多选时为整块），用于整块高亮。 */
  dragRowSourceIds: Readonly<Ref<ReadonlySet<string>>>;
  dragRowDropPosition: Readonly<Ref<STableDropPosition>>;
  rowDragTrigger: Readonly<Ref<'handle' | 'row'>>;
  animateRowDrag: Readonly<Ref<ResolvedDragAnimation>>;
  canRowDrag: (rowIndex: number) => boolean;
  onRowDragStart: (rowIndex: number, event: DragEvent) => boolean | void;
  onRowDragOver: (rowIndex: number, event: DragEvent) => void;
  onRowDragEnd: () => void;
  onRowDrop: () => void | Promise<void>;
  // 框选
  cellRange: Readonly<Ref<STableCellRange | null>>;
  cellSelectionRanges: Readonly<Ref<STableCellRange[]>>;
  isCellRangeDragging: Readonly<Ref<boolean>>;
  onCellRangeMousedown: (rowId: string, columnId: string, event: MouseEvent) => void;
  onCellRangeMouseenter: (rowId: string, columnId: string, event?: MouseEvent) => void;
  /** 焦点进入单元格时收敛框选锚点，保证方向键相对可见焦点移动。 */
  onCellRangeFocus: (rowId: string, columnId: string) => void;
  onCellRangeContextMenu: (rowId: string, columnId: string) => void;
  onCellRangeSelectAll: () => void;
  onCellRangeMove: (direction: 'up' | 'down' | 'left' | 'right') => void;
  onCellRangeExtend: (direction: 'up' | 'down' | 'left' | 'right') => void;
  onCellRangeExtendToEdge: (direction: 'up' | 'down' | 'left' | 'right') => void;
  onCellRangeClear: () => void;
  cellRangeEnabled: Readonly<Ref<boolean>>;
  getFocusedCell: () => { rowId: string; columnId: string } | undefined;
  // 渲染配置与缓存 token
  treeIndentSize: Readonly<Ref<number | undefined>>;
  cellRenderToken: Readonly<Ref<ReadonlyMap<string, readonly unknown[]>>>;
  dataSourceToken: Readonly<Ref<readonly TData[]>>;
  rowClassName: Readonly<
    Ref<string | ((record: TData, rowIndex: number) => string | undefined) | undefined>
  >;
  rowStyle: Readonly<
    Ref<
      CSSProperties | ((record: TData, rowIndex: number) => CSSProperties | undefined) | undefined
    >
  >;
  customRow: Readonly<
    Ref<((record: TData, rowIndex: number) => Record<string, unknown> | undefined) | undefined>
  >;
  customCell: Readonly<
    Ref<
      | ((
          record: TData,
          rowIndex: number,
          column: STableColumn<TData>
        ) => Record<string, unknown> | undefined)
      | undefined
    >
  >;
  ignoreCellKey: Readonly<Ref<boolean | undefined>>;
  keyboardNavigation: Readonly<Ref<boolean>>;
  fixedHeader: Readonly<Ref<boolean>>;
  isRowSelected: (row: Row<TableFeatures, TData>) => boolean;
  // 键盘导航与编辑委托
  onNavigateCell: (
    rowIndex: number,
    columnIndex: number,
    direction: 'up' | 'down' | 'left' | 'right'
  ) => boolean;
  onTabNavigate: (rowIndex: number, columnIndex: number, backwards: boolean) => boolean;
  onStartKeyboardEdit: (
    row: Row<TableFeatures, TData>,
    columnId: string,
    initialValue?: string
  ) => boolean;
  onClearKeyboardEdit: (row: Row<TableFeatures, TData>, columnId: string) => boolean;
  // 行 / 单元格事件统一分发
  onBodyEvent: BodyEventDispatcher<TData>;
}

export const TablePresentationContextKey: InjectionKey<TablePresentationContext<any>> = Symbol(
  'STablePresentationContext'
);
export const TableHeaderContextKey: InjectionKey<TableHeaderContext> =
  Symbol('STableHeaderContext');
export const TableBodyContextKey: InjectionKey<TableBodyContext<any>> = Symbol('STableBodyContext');

const injectRequired = <T>(key: InjectionKey<T>, name: string): T => {
  const context = inject(key);
  if (!context) {
    throw new Error(`[STable] 缺少 ${name}，请确认在 STable 内部使用子组件。`);
  }
  return context;
};

export const injectTablePresentationContext = <TData extends RowData = RowData>() =>
  injectRequired(
    TablePresentationContextKey,
    'TablePresentationContext'
  ) as TablePresentationContext<TData>;

export const injectTableHeaderContext = () =>
  injectRequired(TableHeaderContextKey, 'TableHeaderContext');

export const injectTableBodyContext = <TData extends RowData = RowData>() =>
  injectRequired(TableBodyContextKey, 'TableBodyContext') as TableBodyContext<TData>;
