import type { VNodeChild } from 'vue';
import type { RowData } from '@tanstack/table-core';
import type { STableRowKey } from '@zchengfeng/s-table-core';
import type {
  STableCellRange,
  STableColumn,
  STableCopyOptions,
  STableFooterContext,
  STableGroupRowSlotContext,
  STableTitleContext,
} from './features';

// 表格插槽
export interface STableContextMenuSlotContext<TData extends RowData = RowData> {
  /** 右键点击的行原始数据。 */
  row: TData;
  /** 当前可见行中的索引。 */
  rowIndex: number;
  /** 关闭菜单。 */
  close: () => void;
}

/** 框选弹出层中的单个业务单元格明细。 */
export interface STableCellRangeCell<TData extends RowData = RowData> {
  /** 所在行数据（已合并未持久化编辑补丁）。 */
  record: TData;
  /** 所在行唯一键。 */
  rowKey: STableRowKey;
  /** 页内可见行索引（0-based）。 */
  rowIndex: number;
  /** 业务列定义。 */
  column: STableColumn<TData>;
  /** 业务列 ID。 */
  columnId: string;
  /** 可见叶子列索引（0-based）。 */
  columnIndex: number;
  /** 单元格值（已合并未持久化编辑补丁）。 */
  value: unknown;
}

/** `#cellRangePopover` 框选区域弹出层插槽作用域。 */
export interface STableCellRangePopoverSlotContext<TData extends RowData = RowData> {
  /** 当前活动框选范围（含 startRow / endRow / startCol / endCol）。 */
  range: STableCellRange;
  /** 全部框选区间快照（支持 Ctrl/Cmd 多区间）。 */
  ranges: STableCellRange[];
  /** 框选起始行索引（0-based，已规范化）。 */
  startRow: number;
  /** 框选结束行索引（0-based，已规范化）。 */
  endRow: number;
  /** 框选起始列索引（0-based，已规范化）。 */
  startCol: number;
  /** 框选结束列索引（0-based，已规范化）。 */
  endCol: number;
  /** 框选覆盖的行数据列表（去重、按显示顺序，已合并未持久化编辑补丁）。 */
  rows: TData[];
  /** 框选覆盖的业务列定义列表（已排除内部功能列，去重且按显示顺序）。 */
  columns: STableColumn<TData>[];
  /** 框选覆盖的业务列 ID 列表。 */
  columnIds: string[];
  /** 当前框选范围的二维值矩阵（rows × columns，已排除内部列并合并编辑补丁）。 */
  values: unknown[][];
  /** 全部选中业务单元格明细列表（行优先，多区间重叠已去重，便于自定义运算）。 */
  cells: STableCellRangeCell<TData>[];
  /** 快捷复制当前选区文本（复用内置剪贴板序列化与防公式注入）。 */
  copy: (options?: STableCopyOptions) => Promise<string>;
  /** 清空框选并关闭弹出层。 */
  clearRange: () => void;
  /** 关闭弹出层（不清空当前框选；下次选区变更时自动重新展示）。 */
  close: () => void;
}

export interface STableCellEditorSlotContext<TData extends RowData = RowData> {
  record: TData;
  rowKey: STableRowKey;
  rowIndex: number;
  column: STableColumn<TData>;
  columnId: string;
  value: unknown;
  setValue: (value: unknown) => void;
  commit: () => Promise<boolean>;
  cancel: () => void;
}

export interface STableFilterPanelSlotContext<TData extends RowData = RowData> {
  column: STableColumn<TData>;
  columnId: string;
  selectedKeys: (string | number | boolean)[];
  setSelectedKeys: (values: (string | number | boolean)[]) => void;
  confirm: () => void;
  reset: () => void;
  close: () => void;
}

export interface STableSlots<TData extends RowData = RowData> {
  /**
   * @desc 表格标题。参数为 `{ currentPageData }`。
   */
  title?: (scope: STableTitleContext<TData>) => VNodeChild;
  /**
   * @desc 表格页脚。参数为当前页数据与分页信息。
   */
  footer?: (scope: STableFooterContext<TData>) => VNodeChild;
  /**
   * @desc 表格汇总行（渲染为 tfoot，位于 body 之后、footer 之前）。
   */
  summary?: () => VNodeChild;
  /**
   * @desc 上下文菜单（右键菜单）。
   */
  contextMenu?: (scope: STableContextMenuSlotContext<TData>) => VNodeChild;
  /**
   * @desc 表格空状态。
   */
  empty?: () => VNodeChild;
  /**
   * @desc 表格加载状态。
   */
  loading?: () => VNodeChild;
  /**
   * @desc 展开行内容。参数为 `{ record, index, expanded }`。
   */
  expandedRowRender?: (scope: { record: TData; index: number; expanded: boolean }) => VNodeChild;
  /**
   * @desc 滚动触底时显示的内容（如加载指示器）。
   */
  scrollToBottom?: () => VNodeChild;
  /**
   * @desc 行拖拽句柄内容（替换默认拖拽图标）。
   */
  rowDragHandle?: (scope: { record: TData; index: number }) => VNodeChild;
  /** 自定义单元格编辑器。 */
  cellEditor?: (scope: STableCellEditorSlotContext<TData>) => VNodeChild;
  /** 自定义列过滤面板。 */
  filterPanel?: (scope: STableFilterPanelSlotContext<TData>) => VNodeChild;
  /** 自定义整行分组内容。 */
  groupRow?: (scope: STableGroupRowSlotContext<TData>) => VNodeChild;
  /** 单元格框选弹出层（框选完成后自动锚定在框选区域旁，便于展示合计/均值或自定义操作）。 */
  cellRangePopover?: (scope: STableCellRangePopoverSlotContext<TData>) => VNodeChild;
}
