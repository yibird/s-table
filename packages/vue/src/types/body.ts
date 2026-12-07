import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type { VirtualItem } from '@tanstack/vue-virtual';
import type { STableEditMode, STableRowKey } from './config';

/** Body 事件映射（供 Body 事件委托与 TableBodyContext 共享，免去 11 个中间 emits 转发）。 */
export type BodyEventMap<TData extends RowData = RowData> = {
  rowContextMenu: [row: Row<TableFeatures, TData>, index: number, event: MouseEvent];
  rowClick: [row: Row<TableFeatures, TData>, index: number, event: MouseEvent];
  rowDoubleClick: [row: Row<TableFeatures, TData>, index: number, event: MouseEvent];
  rowMouseEnter: [row: Row<TableFeatures, TData>, index: number, event: MouseEvent];
  rowMouseLeave: [row: Row<TableFeatures, TData>, index: number, event: MouseEvent];
  cellClick: [
    row: Row<TableFeatures, TData>,
    columnId: string,
    index: number,
    columnIndex: number,
    event: MouseEvent,
  ];
  cellDoubleClick: [
    row: Row<TableFeatures, TData>,
    columnId: string,
    index: number,
    columnIndex: number,
    event: MouseEvent,
  ];
  cellContextMenu: [
    row: Row<TableFeatures, TData>,
    columnId: string,
    index: number,
    columnIndex: number,
    event: MouseEvent,
  ];
  cellMouseEnter: [
    row: Row<TableFeatures, TData>,
    columnId: string,
    index: number,
    columnIndex: number,
    event: MouseEvent,
  ];
  cellMouseLeave: [
    row: Row<TableFeatures, TData>,
    columnId: string,
    index: number,
    columnIndex: number,
    event: MouseEvent,
  ];
  cellKeyDown: [
    row: Row<TableFeatures, TData>,
    columnId: string,
    index: number,
    columnIndex: number,
    event: KeyboardEvent,
  ];
};

export type BodyEventDispatcher<TData extends RowData = RowData> = <
  TEvent extends keyof BodyEventMap<TData>,
>(
  event: TEvent,
  ...args: BodyEventMap<TData>[TEvent]
) => void;

/** 虚拟滚动 API（父层预计算直传，保持热路径稳定性）。 */
export type BodyVirtualApi = {
  enabled: boolean;
  items: VirtualItem[];
  /** 写入 DOM 轨道的总高度（超过浏览器安全上限时已线性压缩）。 */
  domTotalHeight: number;
  /** 逻辑总高度。 */
  totalSize: number;
  /** 固定行高（配置数字 rowHeight 且无 autoHeight 时有值）；用于跳过非展开行 ResizeObserver。 */
  fixedRowHeight: number | null;
  /** 将虚拟项逻辑起点映射到 DOM 轨道内的 translateY 像素值。 */
  getRowVisualTop: (itemStart: number) => number;
  /** 读取已测量的主行高度（展开详情行定位用；未测量时回退 fallback）。 */
  getMeasuredMainHeight: (rowId: string, fallback: number) => number;
  measureElement: (el: Element | null) => void;
  measureExpandedElement: (rowId: string, el: Element | null) => void;
};

/** 仅在启停/切换编辑目标时变化的轻量定位对象（击键修改草稿不触发变化）。 */
export type BodyEditingTarget = {
  mode: STableEditMode;
  rowKey: STableRowKey;
  columnId?: string;
  /** 本次编辑涵盖的列 ID 集合（行编辑时含全部可编辑列）。 */
  columnIds: ReadonlySet<string>;
};

export type BodyEditorNavigateDirection = 'up' | 'down' | 'prev-editable' | 'next-editable';

/** 编辑与 O(1) 脏补丁 API（父层预计算直传，草稿值按需在活动编辑器内读取）。 */
export type BodyEditingApi<TData = unknown> = {
  /** 当前编辑目标（仅启停编辑变化，敲字不触发 Body 全表重算）。 */
  target: BodyEditingTarget | null;
  commitOnBlur?: boolean;
  /** 仅由活动编辑器读取当前草稿值。 */
  getDraftValue: (columnId: string) => unknown;
  /** 读取当前编辑单元格的校验失败文案。 */
  getValidationError: (rowKey: STableRowKey, columnId: string) => string | undefined;
  /** O(1) 脏补丁读取：命中时优先返回已提交 patch 值，否则调用 fallback。 */
  getCellValue: (rowId: string, columnId: string, fallback: () => unknown) => unknown;
  /** 判断单元格是否存在未同步回 dataSource 的脏补丁。 */
  isCellDirty: (rowId: string, columnId: string) => boolean;
  /** 单行补丁版本（供 cellRenderCache 仅失效该行）。 */
  getRowPatchRevision: (rowId: string) => number;
  /** 返回应用了 O(1) 补丁后的行记录（无补丁时原样返回）。 */
  resolvePatchedRecord: (rowId: string, fallbackRecord: TData) => TData;
  onSetValue: (columnId: string, value: unknown) => void;
  onCommit: () => Promise<boolean>;
  onCancel: () => void;
  /** 编辑提交后的电子表格键盘焦点跳转（Enter 上下行、Tab 前后可编辑列）。 */
  onNavigateAfterCommit?: (
    rowIndex: number,
    columnId: string,
    direction: BodyEditorNavigateDirection
  ) => void;
};
