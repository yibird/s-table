import { computed, onBeforeUnmount, shallowRef, watch, type Ref, type ShallowRef } from 'vue';
import type { CellSelectionState, Row, RowData, Table, TableFeatures } from '@tanstack/vue-table';
import type {
  STableCellRange,
  STableCellRangeCell,
  STableCellRangeCopyEvent,
  STableCellRangePopoverSlotContext,
  STableCellRangeSelection,
  STableColumn,
  STableCopyOptions,
  STableRowKey,
  STableRowKeyField,
  STableTree,
} from '../../types';
import { SEQ_COLUMN_ID } from '../../constants';
import {
  decodeRowKey,
  getCachedCell,
  getOwnerDocument,
  isInternalColumn,
  serializeRangeBlock,
} from '../../utils';
import type { useCellPatchStore } from '../data/useCellPatchStore';

type STableInstance<TData extends RowData> = Table<TableFeatures, TData>;

/** Async Clipboard 被拒绝时的同步兜底；恢复焦点，避免临时 textarea 抢走键盘焦点。 */
const fallbackCopyText = (text: string, doc: Document): boolean => {
  const previousFocus = doc.activeElement;
  const field = doc.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  doc.body.appendChild(field);
  field.select();
  try {
    return doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    (previousFocus as HTMLElement | null)?.focus?.({ preventScroll: true });
  }
};

const isEditableCopyTarget = (target: EventTarget | null) =>
  Boolean(
    (target as Element | null)?.closest?.(
      'input, textarea, [contenteditable]:not([contenteditable="false"])'
    )
  );

/**
 * 区间索引必须是非负整数。
 * `NaN` / `Infinity` / 小数 / 负数在数组取值时同样得到 `undefined`，
 * 这里提前拦截只是把「非法输入」显式化，避免 `Math.min` 把 `NaN` 扩散到整条计算链。
 */
const isRangeIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** `useCellRange` 的入参约束（内聚框选交互、多区间 API 与剪贴板复制）。 */
export type UseSTableCellRangeOptions<TData extends RowData> = {
  table: STableInstance<TData>;
  enabled?: Readonly<Ref<boolean>>;
  rows: Readonly<Ref<Row<TableFeatures, TData>[]>>;
  cellSelectionState: Readonly<Ref<CellSelectionState>>;
  visibleColumnIds?: Readonly<Ref<string[]>>;
  cellRangeSelection: Readonly<Ref<STableCellRangeSelection | undefined>>;
  dataSource?: Readonly<Ref<readonly TData[]>>;
  rowKey?: Readonly<Ref<STableRowKeyField<TData> | ((record: TData) => STableRowKey) | undefined>>;
  tree?: Readonly<Ref<STableTree<TData> | undefined>>;
  rootRef?: Readonly<ShallowRef<HTMLElement | null>>;
  getColumnById?: (columnId: string) => STableColumn<TData> | undefined;
  patchStore?: ReturnType<typeof useCellPatchStore<TData>>;
  getOnCellRangeCopy?: () => ((payload: STableCellRangeCopyEvent) => boolean | void) | undefined;
  onSelectionChange?: (range: STableCellRange) => void;
  onSelectionEnd?: (range: STableCellRange, records: TData[]) => void;
  onRangeClear?: () => void;
};

/**
 * TanStack `cellSelectionFeature` 的一体化 Vue 适配层：
 * 统一承载框选拖拽、多区间操作、键盘扩选、焦点坐标与 TSV 剪贴板复制。
 */
export const useCellRange = <TData extends RowData>({
  table,
  enabled,
  rows,
  cellSelectionState,
  visibleColumnIds,
  cellRangeSelection,
  dataSource,
  rowKey: rowKeyConfig,
  tree,
  rootRef,
  getColumnById,
  patchStore,
  getOnCellRangeCopy,
  onSelectionChange,
  onSelectionEnd,
  onRangeClear,
}: UseSTableCellRangeOptions<TData>) => {
  const isCellRangeDragging = shallowRef(false);
  const isEnabled = () => enabled?.value ?? Boolean(cellRangeSelection.value);
  let removeInteractionListeners: (() => void) | undefined;
  let previousRowKeys: string[] | undefined;
  let rowHeaderAnchorRowId: string | null = null;
  let rowHeaderMultiInclude = false;
  let activeMultiDragAnchor: { rowId: string; columnId: string } | null = null;
  let lastCopiedText = '';

  const sameRange = (left: STableCellRange | null, right: STableCellRange | null): boolean =>
    left !== null &&
    right !== null &&
    left.startRow === right.startRow &&
    left.startCol === right.startCol &&
    left.endRow === right.endRow &&
    left.endCol === right.endCol;

  const toPublicRange = (bounds: {
    minRowIndex: number;
    maxRowIndex: number;
    minColumnIndex: number;
    maxColumnIndex: number;
  }): STableCellRange | null => {
    const renderedRows = rows.value;
    if (renderedRows.length === 0) return null;
    const firstRenderedRowIndex = renderedRows[0]?.getDisplayIndex() ?? 0;
    const startRow = bounds.minRowIndex - firstRenderedRowIndex;
    const endRow = bounds.maxRowIndex - firstRenderedRowIndex;
    if (
      startRow < 0 ||
      endRow < 0 ||
      startRow >= renderedRows.length ||
      endRow >= renderedRows.length
    ) {
      return null;
    }
    return {
      startRow,
      startCol: bounds.minColumnIndex,
      endRow,
      endCol: bounds.maxColumnIndex,
    };
  };

  /** 当前激活框选区间（页内索引范围）。 */
  const cellRange = computed<STableCellRange | null>(() => {
    if (cellSelectionState.value.length === 0 || rows.value.length === 0) return null;
    const bounds = table.getCellSelectionBounds();
    const activeBounds = bounds[bounds.length - 1];
    return activeBounds ? toPublicRange(activeBounds) : null;
  });

  const resolveIncludeRanges = (stopOnExclude: boolean): STableCellRange[] | null => {
    const state = cellSelectionState.value;
    const renderedRows = rows.value;
    if (state.length === 0 || renderedRows.length === 0) return [];
    const rowIndexMap = new Map<string, number>();
    for (let i = 0; i < renderedRows.length; i++) rowIndexMap.set(renderedRows[i]!.id, i);
    const displayColumns = getDisplayColumns();
    const colIndexMap = new Map<string, number>();
    for (let i = 0; i < displayColumns.length; i++) colIndexMap.set(displayColumns[i]!.id, i);
    const result: STableCellRange[] = [];
    for (let i = 0; i < state.length; i++) {
      const entry = state[i]!;
      if (entry.operation === 'exclude') {
        if (stopOnExclude) return null;
        continue;
      }
      const r1 = rowIndexMap.get(entry.anchorRowId);
      const r2 = rowIndexMap.get(entry.focusRowId);
      const c1 = colIndexMap.get(entry.anchorColumnId);
      const c2 = colIndexMap.get(entry.focusColumnId);
      if (r1 === undefined || r2 === undefined || c1 === undefined || c2 === undefined) continue;
      result.push({
        startRow: Math.min(r1, r2),
        endRow: Math.max(r1, r2),
        startCol: Math.min(c1, c2),
        endCol: Math.max(c1, c2),
      });
    }
    return result;
  };

  /**
   * 多区间模式下全部 `include` 区间（页内归一化索引）。
   * 单区间返回空数组，让渲染层走零开销单区间快速路径。
   */
  const cellSelectionRanges = computed<STableCellRange[]>(() =>
    cellSelectionState.value.length <= 1 ? [] : (resolveIncludeRanges(false) ?? [])
  );

  /** TanStack 焦点坐标（仅投影两个字符串，避免物化整行 Cell）。 */
  const focusedCell = computed<{ rowId: string; columnId: string } | undefined>(() => {
    const range = cellSelectionState.value.at(-1);
    return range ? { rowId: range.anchorRowId, columnId: range.anchorColumnId } : undefined;
  });

  const emitIfRangeChanged = (before: STableCellRange | null) => {
    const after = cellRange.value;
    if (!after || sameRange(before, after)) return;
    onSelectionChange?.({ ...after });
  };

  const getCell = (rowId: string, columnId: string) => {
    const row =
      table.getPrePaginatedRowModel().rowsById[rowId] ?? table.getCoreRowModel().rowsById[rowId];
    const column = table.getColumn(columnId);
    return row && column ? getCachedCell(row, column) : undefined;
  };

  const collectRowKeys = (): string[] => table.getCoreRowModel().flatRows.map((row) => row.id);

  const collectRangeRecords = (range: STableCellRange): TData[] => {
    const minRow = Math.min(range.startRow, range.endRow);
    const maxRow = Math.max(range.startRow, range.endRow);
    const records: TData[] = [];
    const hasPatches = Boolean(patchStore?.hasAnyPatches.value);
    for (let index = minRow; index <= maxRow; index++) {
      const row = rows.value[index];
      if (!row) continue;
      records.push(
        hasPatches && patchStore ? patchStore.resolveRecord(row.id, row.original) : row.original
      );
    }
    return records;
  };

  const getBusinessColumnSpan = (): { firstId: string; lastId: string } | null => {
    const displayColumns = getDisplayColumns();
    let firstId: string | undefined;
    let lastId: string | undefined;
    for (let i = 0; i < displayColumns.length; i++) {
      const id = displayColumns[i]!.id;
      if (isInternalColumn(id)) continue;
      if (!firstId) firstId = id;
      lastId = id;
    }
    return firstId && lastId ? { firstId, lastId } : null;
  };

  const resetDragAnchors = () => {
    rowHeaderAnchorRowId = null;
    rowHeaderMultiInclude = false;
    activeMultiDragAnchor = null;
  };

  const updateLastIncludeRange = (
    anchorRowId: string,
    anchorColumnId: string,
    focusRowId: string,
    focusColumnId: string
  ) => {
    table.setCellSelection((previous) => {
      const updated = {
        anchorRowId,
        anchorColumnId,
        focusRowId,
        focusColumnId,
        operation: 'include' as const,
      };
      if (previous.length === 0) return [updated];
      const next = previous.slice(0, -1);
      next.push(updated);
      return next;
    });
  };

  const finishDragging = () => {
    removeInteractionListeners?.();
    removeInteractionListeners = undefined;
    resetDragAnchors();
    if (!isCellRangeDragging.value) return;
    isCellRangeDragging.value = false;
    const range = cellRange.value;
    if (range) onSelectionEnd?.(range, collectRangeRecords(range));
  };

  /** 行号列（SEQ）按下：以首个业务列为锚点列，焦点列固定为末个业务列，行由 Shift / 鼠标决定。 */
  const selectRowHeaderRange = (
    rowId: string,
    businessSpan: { firstId: string; lastId: string },
    event: MouseEvent
  ) => {
    const anchorRowId =
      event.shiftKey && cellSelectionState.value.length > 0
        ? cellSelectionState.value.at(-1)!.anchorRowId
        : rowId;
    const mode =
      !event.shiftKey &&
      (event.ctrlKey || event.metaKey) &&
      cellRangeSelection.value?.multi !== false
        ? 'include'
        : 'replace';
    rowHeaderAnchorRowId = anchorRowId;
    rowHeaderMultiInclude = mode === 'include';
    table.selectCellRange(
      {
        anchorRowId,
        anchorColumnId: businessSpan.firstId,
        focusRowId: rowId,
        focusColumnId: businessSpan.lastId,
      },
      { mode }
    );
  };

  /**
   * 绑定一次拖拽的结束监听与边缘自动滚动（对齐 Surely Vue 拖拽滚动扩展体验），返回卸载函数。
   * 窗口失焦时补发一次 `mouseup`，避免选区永久卡在拖拽态（鼠标在窗口外松开不会触发事件）。
   */
  const bindDragEndListeners = (contextDocument: Document) => {
    const contextWindow = contextDocument.defaultView;
    const scrollContainer =
      rootRef?.value?.querySelector<HTMLElement>('.s-table-container') ?? null;
    const EDGE_PX = 28;
    const MAX_STEP = 18;
    let rafId = 0;
    let pointerX = 0;
    let pointerY = 0;

    const calcScrollDelta = (pos: number, start: number, end: number): number => {
      if (pos < start + EDGE_PX) {
        const ratio = Math.min(1, (start + EDGE_PX - pos) / EDGE_PX);
        return -Math.max(4, Math.round(ratio * MAX_STEP));
      }
      if (pos > end - EDGE_PX) {
        const ratio = Math.min(1, (pos - (end - EDGE_PX)) / EDGE_PX);
        return Math.max(4, Math.round(ratio * MAX_STEP));
      }
      return 0;
    };

    const getScrollDeltas = (rect: DOMRect) => ({
      dx: calcScrollDelta(pointerX, rect.left, rect.right),
      dy: calcScrollDelta(pointerY, rect.top, rect.bottom),
    });

    const tickAutoScroll = () => {
      rafId = 0;
      if (!isCellRangeDragging.value || !scrollContainer) return;
      const rect = scrollContainer.getBoundingClientRect();
      const { dx, dy } = getScrollDeltas(rect);
      if (!dx && !dy) return;

      const prevTop = scrollContainer.scrollTop;
      const prevLeft = scrollContainer.scrollLeft;
      if (dy) scrollContainer.scrollTop += dy;
      if (dx) scrollContainer.scrollLeft += dx;
      if (scrollContainer.scrollTop !== prevTop || scrollContainer.scrollLeft !== prevLeft) {
        const cx = Math.min(Math.max(pointerX, rect.left + 2), rect.right - 2);
        const cy = Math.min(Math.max(pointerY, rect.top + 2), rect.bottom - 2);
        const hit = contextDocument
          .elementFromPoint?.(cx, cy)
          ?.closest?.('td[data-row-id][data-column-id]') as HTMLElement | null;
        if (hit?.dataset.rowId && hit.dataset.columnId) {
          handleCellMouseEnter(hit.dataset.rowId, hit.dataset.columnId);
        }
        rafId = contextWindow?.requestAnimationFrame(tickAutoScroll) ?? 0;
      }
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!scrollContainer || !isCellRangeDragging.value) return;
      pointerX = moveEvent.clientX;
      pointerY = moveEvent.clientY;
      if (!rafId && contextWindow?.requestAnimationFrame) {
        const { dx, dy } = getScrollDeltas(scrollContainer.getBoundingClientRect());
        if (dx || dy) rafId = contextWindow.requestAnimationFrame(tickAutoScroll);
      }
    };

    const handleMouseUp = () => finishDragging();
    const handleWindowBlur = () => {
      const MouseEventCtor = contextWindow?.MouseEvent ?? MouseEvent;
      contextDocument.dispatchEvent(new MouseEventCtor('mouseup'));
    };
    contextDocument.addEventListener('mouseup', handleMouseUp, { once: true });
    contextDocument.addEventListener('mousemove', handleMouseMove, { passive: true });
    contextWindow?.addEventListener('blur', handleWindowBlur, { once: true });
    return () => {
      if (rafId && contextWindow?.cancelAnimationFrame) contextWindow.cancelAnimationFrame(rafId);
      rafId = 0;
      contextDocument.removeEventListener('mouseup', handleMouseUp);
      contextDocument.removeEventListener('mousemove', handleMouseMove);
      contextWindow?.removeEventListener('blur', handleWindowBlur);
    };
  };

  const handleCellMouseDown = (rowId: string, columnId: string, event: MouseEvent) => {
    if (!isEnabled()) return;
    const isRowHeaderSeq = columnId === SEQ_COLUMN_ID;
    const cell = isRowHeaderSeq ? undefined : getCell(rowId, columnId);
    const businessSpan = isRowHeaderSeq ? getBusinessColumnSpan() : null;
    if (isRowHeaderSeq ? !businessSpan : !cell?.getCanSelect()) return;

    removeInteractionListeners?.();
    const contextDocument = getOwnerDocument(event.currentTarget as Node | null);
    // 事件目标已脱离文档时取不到所属 document，无法安全绑定拖拽结束监听；
    // 直接放弃本次拖拽，避免后续访问 null 抛错并让选区卡在拖拽态。
    if (!contextDocument) return;

    const before = cellRange.value;
    const isMultiIncludeStart =
      !isRowHeaderSeq &&
      cell !== undefined &&
      !event.shiftKey &&
      (event.ctrlKey || event.metaKey) &&
      cellRangeSelection.value?.multi !== false;

    let focusTargetAfterStart: HTMLElement | null = null;
    if (isRowHeaderSeq && businessSpan) {
      activeMultiDragAnchor = null;
      selectRowHeaderRange(rowId, businessSpan, event);
    } else if (isMultiIncludeStart) {
      // 对齐 Surely Vue：Ctrl/Cmd + 点击/拖拽始终追加独立 include 区间，不挖洞 exclude。
      resetDragAnchors();
      activeMultiDragAnchor = { rowId, columnId };
      event.preventDefault();
      focusTargetAfterStart =
        (event.target as HTMLElement | null)?.closest?.('td[tabindex]') ?? null;
      table.selectCellRange(
        {
          anchorRowId: rowId,
          anchorColumnId: columnId,
          focusRowId: rowId,
          focusColumnId: columnId,
        },
        { mode: 'include' }
      );
    } else if (cell) {
      resetDragAnchors();
      cell.getSelectionStartHandler(contextDocument)(event);
    }
    if (dataSource) previousRowKeys ??= collectRowKeys();
    isCellRangeDragging.value = true;
    // 在置位拖拽态后再补回焦点：handleCellFocus 会跳过拖拽中焦点事件，不会把多区间重置为单格。
    focusTargetAfterStart?.focus?.({ preventScroll: true });
    emitIfRangeChanged(before);

    removeInteractionListeners = bindDragEndListeners(contextDocument);
  };

  const handleCellMouseEnter = (rowId: string, columnId: string, event?: MouseEvent) => {
    if (!isEnabled() || !isCellRangeDragging.value) return;
    const before = cellRange.value;
    if (rowHeaderAnchorRowId !== null) {
      const businessSpan = getBusinessColumnSpan();
      if (!businessSpan) return;
      if (rowHeaderMultiInclude) {
        updateLastIncludeRange(
          rowHeaderAnchorRowId,
          businessSpan.firstId,
          rowId,
          businessSpan.lastId
        );
      } else {
        table.selectCellRange(
          {
            anchorRowId: rowHeaderAnchorRowId,
            anchorColumnId: businessSpan.firstId,
            focusRowId: rowId,
            focusColumnId: businessSpan.lastId,
          },
          { mode: 'replace' }
        );
      }
      emitIfRangeChanged(before);
      return;
    }
    if (activeMultiDragAnchor !== null) {
      const targetCell = getCell(rowId, columnId);
      if (!targetCell?.getCanSelect()) return;
      updateLastIncludeRange(
        activeMultiDragAnchor.rowId,
        activeMultiDragAnchor.columnId,
        rowId,
        columnId
      );
      emitIfRangeChanged(before);
      return;
    }
    const cell = getCell(rowId, columnId);
    if (!cell) return;
    cell.getSelectionExtendHandler()(event);
    emitIfRangeChanged(before);
  };

  const handleCellContextMenu = (rowId: string, columnId: string) => {
    if (!isEnabled()) return;
    const cell = getCell(rowId, columnId);
    if (!cell?.getCanSelect() || cell.getIsSelected()) return;
    const before = cellRange.value;
    table.selectCellRange({
      anchorRowId: rowId,
      anchorColumnId: columnId,
      focusRowId: rowId,
      focusColumnId: columnId,
    });
    if (dataSource) previousRowKeys ??= collectRowKeys();
    emitIfRangeChanged(before);
  };

  /**
   * DOM 焦点进入单元格时收敛框选锚点。
   * 用于 Tab 进入表格、`focusCell` 之外的程序化 `focus()` 等「焦点先到、选区未动」的场景，
   * 避免随后按方向键时以旧锚点为基准移动，出现焦点与高亮分叉。
   */
  const handleCellFocus = (rowId: string, columnId: string) => {
    if (!isEnabled() || isCellRangeDragging.value) return;
    const current = cellSelectionState.value.at(-1);
    if (current && current.anchorRowId === rowId && current.anchorColumnId === columnId) return;
    const cell = getCell(rowId, columnId);
    if (!cell?.getCanSelect()) return;
    const before = cellRange.value;
    table.selectCellRange({
      anchorRowId: rowId,
      anchorColumnId: columnId,
      focusRowId: rowId,
      focusColumnId: columnId,
    });
    if (dataSource) previousRowKeys ??= collectRowKeys();
    emitIfRangeChanged(before);
  };

  const clearCellRange = () => {
    const hadRange = cellSelectionState.value.length > 0;
    removeInteractionListeners?.();
    removeInteractionListeners = undefined;
    resetDragAnchors();
    isCellRangeDragging.value = false;
    table.resetCellSelection(true);
    previousRowKeys = undefined;
    if (hadRange) onRangeClear?.();
  };

  // ==================== 多区间 & 键盘扩选 API ====================
  const getDisplayColumns = () => [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];

  const getCellRangeSnapshot = () => (cellRange.value ? { ...cellRange.value } : null);

  const getCellRanges = (): STableCellRange[] => {
    // 对齐 Surely Vue：纯 include 多区间保留用户原始区间（不按 disjoint 合并/拆碎重叠区）。
    const raw = resolveIncludeRanges(true);
    if (raw) return raw;
    return table
      .getCellSelectionBounds()
      .map(toPublicRange)
      .filter((range): range is STableCellRange => range !== null);
  };

  const setCellRange = (
    range: STableCellRange | null,
    options: { mode?: 'replace' | 'include' | 'exclude' } = {}
  ): boolean => {
    if (range === null) {
      clearCellRange();
      return true;
    }
    if (
      !isRangeIndex(range.startRow) ||
      !isRangeIndex(range.endRow) ||
      !isRangeIndex(range.startCol) ||
      !isRangeIndex(range.endCol)
    ) {
      return false;
    }
    const startRow = rows.value[Math.min(range.startRow, range.endRow)];
    const endRow = rows.value[Math.max(range.startRow, range.endRow)];
    const displayColumns = getDisplayColumns();
    const startColumnId = displayColumns[Math.min(range.startCol, range.endCol)]?.id;
    const endColumnId = displayColumns[Math.max(range.startCol, range.endCol)]?.id;
    if (!startRow || !endRow || !startColumnId || !endColumnId) return false;
    table.selectCellRange(
      {
        anchorRowId: startRow.id,
        anchorColumnId: startColumnId,
        focusRowId: endRow.id,
        focusColumnId: endColumnId,
      },
      { mode: options.mode ?? 'replace' }
    );
    onSelectionChange?.(range);
    return true;
  };

  const addCellRange = (
    range: STableCellRange,
    options: { mode?: 'include' | 'exclude' } = {}
  ): boolean => setCellRange(range, { mode: options.mode ?? 'include' });

  const clearCellRangeAt = (index?: number) => {
    if (index === undefined) {
      clearCellRange();
      return;
    }
    // 非法索引原本就过滤不掉任何区间；显式拦截避免把 NaN 交给 TanStack updater。
    if (!isRangeIndex(index)) return;
    table.setCellSelection((previous) => previous.filter((_, current) => current !== index));
  };

  const focusCell = (rowIndex: number, columnIndex: number): boolean =>
    setCellRange({
      startRow: rowIndex,
      endRow: rowIndex,
      startCol: columnIndex,
      endCol: columnIndex,
    });

  const notifyActiveRange = () => {
    const active = cellRange.value;
    if (active) onSelectionChange?.(active);
  };

  const selectAllCellRange = () => {
    if (!cellRangeSelection.value) return;
    table.selectAllCells();
    notifyActiveRange();
  };

  const moveCellRange = (direction: 'up' | 'down' | 'left' | 'right') => {
    if (!cellRangeSelection.value) return;
    table.moveCellSelection(direction);
    notifyActiveRange();
  };

  const extendCellRange = (direction: 'up' | 'down' | 'left' | 'right') => {
    if (!cellRangeSelection.value) return;
    table.extendCellSelection(direction);
    notifyActiveRange();
  };

  const extendCellRangeToEdge = (direction: 'up' | 'down' | 'left' | 'right') => {
    const range = cellSelectionState.value.at(-1);
    const renderedRows = rows.value;
    if (!cellRangeSelection.value || !range || renderedRows.length === 0) return;

    let focusRowId = range.focusRowId;
    let focusColumnId = range.focusColumnId;
    if (direction === 'up' || direction === 'down') {
      const edgeRow = direction === 'up' ? renderedRows[0] : renderedRows.at(-1);
      if (edgeRow) focusRowId = edgeRow.id;
    } else {
      const displayColumns = getDisplayColumns();
      const ordered = direction === 'left' ? displayColumns : [...displayColumns].reverse();
      const edgeColumn = ordered.find((column) =>
        getCachedCell(renderedRows[0]!, column).getCanSelect()
      );
      if (edgeColumn) focusColumnId = edgeColumn.id;
    }

    table.selectCellRange(
      {
        anchorRowId: range.anchorRowId,
        anchorColumnId: range.anchorColumnId,
        focusRowId,
        focusColumnId,
      },
      { mode: 'replace' }
    );
    notifyActiveRange();
  };

  // ==================== 框选菜单 / 弹出层共享上下文 ====================
  type DisplayColumn = ReturnType<typeof getDisplayColumns>[number];
  type CellValueResolver = (row: Row<TableFeatures, TData>, column: DisplayColumn) => unknown;

  const resolveRowRecord = (row: Row<TableFeatures, TData>) =>
    patchStore?.hasAnyPatches.value ? patchStore.resolveRecord(row.id, row.original) : row.original;

  /** 生成单元格取值解析器：patch store 中已提交的补丁优先于 TanStack 原始值。 */
  const createCellValueResolver = (hasPatches: boolean): CellValueResolver => {
    return (row, column) => {
      const patchEntry = hasPatches && patchStore ? patchStore.getRowEntry(row.id) : undefined;
      if (patchEntry && Object.prototype.hasOwnProperty.call(patchEntry.values, column.id)) {
        return patchEntry.values[column.id];
      }
      return getCachedCell(row, column).getValue();
    };
  };

  /**
   * 遍历全部区间，收集去重后的可选单元格，以及涉及的行 / 列索引集合。
   * 多个区间重叠时同一格只出现一次（按 `rowIndex:columnIndex` 去重）。
   */
  const collectRangeCells = (
    ranges: readonly STableCellRange[],
    renderedRows: readonly Row<TableFeatures, TData>[],
    displayColumns: readonly DisplayColumn[],
    resolveCellValue: CellValueResolver
  ) => {
    const rowIndexSet = new Set<number>();
    const colIndexSet = new Set<number>();
    const seenCellKey = new Set<string>();
    const cells: STableCellRangeCell<TData>[] = [];

    for (const item of ranges) {
      const rMin = Math.min(item.startRow, item.endRow);
      const rMax = Math.max(item.startRow, item.endRow);
      const cMin = Math.min(item.startCol, item.endCol);
      const cMax = Math.max(item.startCol, item.endCol);
      for (let r = rMin; r <= rMax; r++) {
        const row = renderedRows[r];
        if (!row) continue;
        rowIndexSet.add(r);
        const record = resolveRowRecord(row);
        const rowKey = decodeRowKey(row.id);
        for (let c = cMin; c <= cMax; c++) {
          const column = displayColumns[c];
          if (!column || isInternalColumn(column.id)) continue;
          const columnDef = getColumnById?.(column.id);
          if (!columnDef) continue;
          colIndexSet.add(c);
          const cellKey = `${r}:${c}`;
          if (seenCellKey.has(cellKey)) continue;
          const cell = getCachedCell(row, column);
          if (!cell.getCanSelect() || cell.getIsCovered?.()) continue;
          seenCellKey.add(cellKey);
          cells.push({
            record,
            rowKey,
            rowIndex: r,
            column: columnDef,
            columnId: column.id,
            columnIndex: c,
            value: resolveCellValue(row, column),
          });
        }
      }
    }
    return { cells, rowIndexSet, colIndexSet };
  };

  /** 把索引集合还原为按显示顺序排列的行记录、业务列定义与列 ID。 */
  const collectSelectedAxes = (
    rowIndexSet: ReadonlySet<number>,
    colIndexSet: ReadonlySet<number>,
    renderedRows: readonly Row<TableFeatures, TData>[],
    displayColumns: readonly DisplayColumn[]
  ) => {
    const sortedRowIndices = Array.from(rowIndexSet).sort((a, b) => a - b);
    const sortedColIndices = Array.from(colIndexSet).sort((a, b) => a - b);

    const rows: TData[] = [];
    for (const index of sortedRowIndices) {
      const row = renderedRows[index];
      if (row) rows.push(resolveRowRecord(row));
    }

    const columns: STableColumn<TData>[] = [];
    const columnIds: string[] = [];
    for (const index of sortedColIndices) {
      const column = displayColumns[index];
      if (!column) continue;
      const columnDef = getColumnById?.(column.id);
      if (!columnDef) continue;
      columns.push(columnDef);
      columnIds.push(column.id);
    }
    return { rows, columns, columnIds };
  };

  /** 生成「活动区间」的二维值矩阵（弹层与自定义渲染最常消费的形状）。 */
  const buildActiveRangeValues = (
    bounds: { startRow: number; endRow: number; startCol: number; endCol: number },
    renderedRows: readonly Row<TableFeatures, TData>[],
    displayColumns: readonly DisplayColumn[],
    resolveCellValue: CellValueResolver
  ): unknown[][] => {
    const activeBusinessColumns = displayColumns
      .slice(bounds.startCol, bounds.endCol + 1)
      .filter((column) => !isInternalColumn(column.id) && Boolean(getColumnById?.(column.id)));
    if (activeBusinessColumns.length === 0) return [];
    const values: unknown[][] = [];
    for (let r = bounds.startRow; r <= bounds.endRow; r++) {
      const row = renderedRows[r];
      if (!row) continue;
      values.push(activeBusinessColumns.map((column) => resolveCellValue(row, column)));
    }
    return values;
  };

  /**
   * 组装框选弹层 / 菜单的共享上下文。
   * 拆成「收集单元格 → 还原行列轴 → 生成活动区间矩阵」三步，
   * 每一段都可以独立阅读与单测，不再是单个四层嵌套的大循环。
   */
  const buildCellRangeSnapshot = (
    activeRange: STableCellRange,
    ranges: STableCellRange[],
    close: () => void
  ): STableCellRangePopoverSlotContext<TData> => {
    const startRow = Math.min(activeRange.startRow, activeRange.endRow);
    const endRow = Math.max(activeRange.startRow, activeRange.endRow);
    const startCol = Math.min(activeRange.startCol, activeRange.endCol);
    const endCol = Math.max(activeRange.startCol, activeRange.endCol);

    const displayColumns = getDisplayColumns();
    const renderedRows = rows.value;
    const resolveCellValue = createCellValueResolver(Boolean(patchStore?.hasAnyPatches.value));

    const { cells, rowIndexSet, colIndexSet } = collectRangeCells(
      ranges,
      renderedRows,
      displayColumns,
      resolveCellValue
    );
    const selected = collectSelectedAxes(rowIndexSet, colIndexSet, renderedRows, displayColumns);
    const values = buildActiveRangeValues(
      { startRow, endRow, startCol, endCol },
      renderedRows,
      displayColumns,
      resolveCellValue
    );

    return {
      range: { startRow, endRow, startCol, endCol },
      ranges,
      startRow,
      endRow,
      startCol,
      endCol,
      rows: selected.rows,
      columns: selected.columns,
      columnIds: selected.columnIds,
      values,
      cells,
      copy: (options) => copyCellRange(options),
      clearRange: () => {
        clearCellRange();
        close();
      },
      close,
    };
  };

  const getCellRangePopoverPayload = (
    close: () => void
  ): STableCellRangePopoverSlotContext<TData> | null => {
    if (cellSelectionState.value.length === 0 || rows.value.length === 0) return null;
    const ranges = getCellRanges();
    const activeRange = ranges[ranges.length - 1];
    if (!activeRange) return null;
    return buildCellRangeSnapshot(activeRange, ranges, close);
  };

  // ==================== 剪贴板序列化与复制 ====================

  /**
   * 单行网格的补丁覆盖：patch store 中已提交的列值优先于 TanStack 原始值。
   * 泛型保留原始单元格类型，避免把网格整体拓宽成 `unknown[][]`。
   */
  const overlayRowPatches = <TCell>(
    rowValues: TCell[],
    ids: readonly string[],
    rowId: string
  ): TCell[] => {
    const entry = patchStore?.getRowEntry(rowId);
    if (!entry) return rowValues;
    return rowValues.map((value, colOffset) => {
      const colId = ids[colOffset];
      return (
        colId && Object.prototype.hasOwnProperty.call(entry.values, colId)
          ? entry.values[colId]
          : value
      ) as TCell;
    });
  };

  const serializeCellRange = (
    options: STableCopyOptions,
    source: STableCellRangeCopyEvent['source'],
    nativeEvent?: KeyboardEvent | ClipboardEvent
  ): STableCellRangeCopyEvent | null => {
    const active = cellRange.value;
    if (!active) return null;
    const bounds = table.getCellSelectionBounds();
    const grids = table.getSelectedCellRangesData();
    const displayIds = visibleColumnIds?.value ?? getDisplayColumns().map((column) => column.id);
    const all = options.ranges === 'all';
    const blocks: string[] = [];
    let columnIds: readonly string[] = [];
    const hasPatches = Boolean(patchStore?.hasAnyPatches.value);
    const renderedRows = rows.value;
    for (let i = all ? 0 : bounds.length - 1; i >= 0 && i < bounds.length; i++) {
      const region = bounds[i]!;
      const rawGrid = grids[i];
      const range = toPublicRange(region);
      if (!rawGrid || !range) continue;
      const ids = displayIds.slice(region.minColumnIndex, region.maxColumnIndex + 1);
      const grid =
        hasPatches && patchStore
          ? rawGrid.map((rowValues, offset) => {
              const row = renderedRows[region.minRowIndex + offset];
              return row ? overlayRowPatches(rowValues, ids, row.id) : rowValues;
            })
          : rawGrid;
      const block = serializeRangeBlock(
        range,
        ids,
        grid,
        options,
        source,
        (id) => getColumnById?.(id)?.header,
        cellRangeSelection.value?.formatRangeCellText
      );
      blocks.push(block.text);
      columnIds = all ? ids : block.columnIds;
    }
    return blocks.length
      ? { range: { ...active }, text: blocks.join('\r\n\r\n'), columnIds, source, nativeEvent }
      : null;
  };

  const canCopyCellRange = (payload: STableCellRangeCopyEvent) =>
    getOnCellRangeCopy?.()?.(payload) !== false;

  const copyCellRange = async (options: STableCopyOptions = {}): Promise<string> => {
    const payload = serializeCellRange(options, 'api');
    if (!payload || !canCopyCellRange(payload)) return '';
    lastCopiedText = payload.text;
    if (options.writeToClipboard !== false && typeof navigator !== 'undefined') {
      try {
        await navigator.clipboard?.writeText?.(payload.text);
      } catch {
        const doc = rootRef?.value?.ownerDocument;
        if (doc) fallbackCopyText(payload.text, doc);
      }
    }
    return payload.text;
  };

  const handleCellRangeCopy = (event: ClipboardEvent) => {
    if (event.defaultPrevented || !event.clipboardData || isEditableCopyTarget(event.target))
      return;
    const payload = serializeCellRange({}, 'clipboard', event);
    if (!payload || !canCopyCellRange(payload) || event.defaultPrevented) return;
    lastCopiedText = payload.text;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', payload.text);
  };

  const handleCellRangeCopyShortcut = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.key.toLowerCase() !== 'c' ||
      (!event.ctrlKey && !event.metaKey) ||
      event.altKey ||
      isEditableCopyTarget(event.target)
    ) {
      return;
    }
    const doc = rootRef?.value?.ownerDocument;
    const clipboard = doc?.defaultView?.navigator.clipboard;
    if (typeof clipboard?.writeText !== 'function') return;
    const payload = serializeCellRange({}, 'keyboard', event);
    if (!payload || !canCopyCellRange(payload) || event.defaultPrevented) return;
    lastCopiedText = payload.text;
    event.preventDefault();
    clipboard.writeText(payload.text).catch(() => {
      if (doc && fallbackCopyText(payload.text, doc)) return;
      console.warn('[STable] 复制框选失败：浏览器拒绝了剪贴板写入权限。');
    });
  };

  const getLastCopiedText = () => lastCopiedText;

  // ==================== 生命周期与失效同步 ====================
  watch(
    () => Boolean(cellRangeSelection.value),
    (active, previous) => {
      if (previous && !active) clearCellRange();
    }
  );

  if (dataSource) {
    watch([dataSource, () => rowKeyConfig?.value, () => tree?.value], () => {
      if (!isEnabled() || !cellRangeSelection.value || cellSelectionState.value.length === 0) {
        return;
      }
      const nextKeys = collectRowKeys();
      const previousKeys = previousRowKeys;
      previousRowKeys = nextKeys;
      if (!previousKeys) return;
      if (
        nextKeys.length !== previousKeys.length ||
        nextKeys.some((key, index) => key !== previousKeys[index])
      ) {
        clearCellRange();
      }
    });
    watch(
      () => cellSelectionState.value.length > 0,
      (hasSelection) => {
        if (!isEnabled()) return;
        if (hasSelection) previousRowKeys ??= collectRowKeys();
        else previousRowKeys = undefined;
      }
    );
  }

  watch(
    () =>
      isEnabled() &&
      !isCellRangeDragging.value &&
      cellRange.value === null &&
      cellSelectionState.value.length > 0,
    (stale) => {
      if (stale) clearCellRange();
    }
  );

  onBeforeUnmount(() => {
    removeInteractionListeners?.();
    removeInteractionListeners = undefined;
    isCellRangeDragging.value = false;
  });

  return {
    cellRange,
    cellSelectionRanges,
    isCellRangeDragging,
    handleCellMouseDown,
    handleCellMouseEnter,
    handleCellContextMenu,
    handleCellFocus,
    getCellRangePopoverPayload,
    clearCellRange,
    focusedCell,
    getCellRangeSnapshot,
    getCellRanges,
    setCellRange,
    addCellRange,
    clearCellRangeAt,
    focusCell,
    selectAllCellRange,
    moveCellRange,
    extendCellRange,
    extendCellRangeToEdge,
    copyCellRange,
    getLastCopiedText,
    handleCellRangeCopy,
    handleCellRangeCopyShortcut,
  };
};

export type STableCellRangeApi<TData extends RowData> = ReturnType<typeof useCellRange<TData>>;
