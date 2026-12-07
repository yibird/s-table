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

  const finishDragging = () => {
    removeInteractionListeners?.();
    removeInteractionListeners = undefined;
    rowHeaderAnchorRowId = null;
    if (!isCellRangeDragging.value) return;
    isCellRangeDragging.value = false;
    const range = cellRange.value;
    if (range) onSelectionEnd?.(range, collectRangeRecords(range));
  };

  const handleCellMouseDown = (rowId: string, columnId: string, event: MouseEvent) => {
    if (!isEnabled()) return;
    const isRowHeaderSeq = columnId === SEQ_COLUMN_ID;
    const cell = isRowHeaderSeq ? undefined : getCell(rowId, columnId);
    const businessSpan = isRowHeaderSeq ? getBusinessColumnSpan() : null;
    if (isRowHeaderSeq ? !businessSpan : !cell?.getCanSelect()) return;

    removeInteractionListeners?.();
    const contextDocument = getOwnerDocument(event.currentTarget as Node | null)!;
    const contextWindow = contextDocument.defaultView;

    const before = cellRange.value;
    if (isRowHeaderSeq && businessSpan) {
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
      table.selectCellRange(
        {
          anchorRowId,
          anchorColumnId: businessSpan.firstId,
          focusRowId: rowId,
          focusColumnId: businessSpan.lastId,
        },
        { mode }
      );
    } else if (cell) {
      rowHeaderAnchorRowId = null;
      cell.getSelectionStartHandler(contextDocument)(event);
    }
    if (dataSource) previousRowKeys ??= collectRowKeys();
    isCellRangeDragging.value = true;
    emitIfRangeChanged(before);

    const handleMouseUp = () => finishDragging();
    const handleWindowBlur = () => {
      const MouseEventCtor = contextWindow?.MouseEvent ?? MouseEvent;
      contextDocument.dispatchEvent(new MouseEventCtor('mouseup'));
    };
    contextDocument.addEventListener('mouseup', handleMouseUp, { once: true });
    contextWindow?.addEventListener('blur', handleWindowBlur, { once: true });
    removeInteractionListeners = () => {
      contextDocument.removeEventListener('mouseup', handleMouseUp);
      contextWindow?.removeEventListener('blur', handleWindowBlur);
    };
  };

  const handleCellMouseEnter = (rowId: string, columnId: string, event?: MouseEvent) => {
    if (!isEnabled() || !isCellRangeDragging.value) return;
    const before = cellRange.value;
    if (rowHeaderAnchorRowId !== null) {
      const businessSpan = getBusinessColumnSpan();
      if (!businessSpan) return;
      table.selectCellRange(
        {
          anchorRowId: rowHeaderAnchorRowId,
          anchorColumnId: businessSpan.firstId,
          focusRowId: rowId,
          focusColumnId: businessSpan.lastId,
        },
        { mode: 'replace' }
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

  const clearCellRange = () => {
    const hadRange = cellSelectionState.value.length > 0;
    removeInteractionListeners?.();
    removeInteractionListeners = undefined;
    rowHeaderAnchorRowId = null;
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

  const getCellRanges = (): STableCellRange[] =>
    table
      .getCellSelectionBounds()
      .map(toPublicRange)
      .filter((range): range is STableCellRange => range !== null);

  const setCellRange = (
    range: STableCellRange | null,
    options: { mode?: 'replace' | 'include' | 'exclude' } = {}
  ): boolean => {
    if (range === null) {
      clearCellRange();
      return true;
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
  const resolveRowRecord = (row: Row<TableFeatures, TData>) =>
    patchStore?.hasAnyPatches.value ? patchStore.resolveRecord(row.id, row.original) : row.original;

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
    const hasPatches = Boolean(patchStore?.hasAnyPatches.value);

    const resolveCellValue = (
      row: Row<TableFeatures, TData>,
      column: (typeof displayColumns)[number]
    ) => {
      const patchEntry = hasPatches && patchStore ? patchStore.getRowEntry(row.id) : undefined;
      if (patchEntry && Object.prototype.hasOwnProperty.call(patchEntry.values, column.id)) {
        return patchEntry.values[column.id];
      }
      return getCachedCell(row, column).getValue();
    };

    const rowIndexSet = new Set<number>();
    const colIndexSet = new Set<number>();
    const seenCellKey = new Set<string>();
    const cells: STableCellRangeCell<TData>[] = [];

    for (let i = 0; i < ranges.length; i++) {
      const item = ranges[i]!;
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

    const sortedRowIndices = Array.from(rowIndexSet).sort((a, b) => a - b);
    const sortedColIndices = Array.from(colIndexSet).sort((a, b) => a - b);

    const selectedRows: TData[] = [];
    for (let i = 0; i < sortedRowIndices.length; i++) {
      const row = renderedRows[sortedRowIndices[i]!];
      if (row) selectedRows.push(resolveRowRecord(row));
    }

    const selectedColumns: STableColumn<TData>[] = [];
    const selectedColumnIds: string[] = [];
    for (let i = 0; i < sortedColIndices.length; i++) {
      const column = displayColumns[sortedColIndices[i]!];
      if (!column) continue;
      const columnDef = getColumnById?.(column.id);
      if (!columnDef) continue;
      selectedColumns.push(columnDef);
      selectedColumnIds.push(column.id);
    }

    const activeBusinessColumns = displayColumns
      .slice(startCol, endCol + 1)
      .filter((column) => !isInternalColumn(column.id) && Boolean(getColumnById?.(column.id)));
    const values: unknown[][] = [];
    if (activeBusinessColumns.length > 0) {
      for (let r = startRow; r <= endRow; r++) {
        const row = renderedRows[r];
        if (!row) continue;
        values.push(activeBusinessColumns.map((column) => resolveCellValue(row, column)));
      }
    }

    return {
      range: { startRow, endRow, startCol, endCol },
      ranges,
      startRow,
      endRow,
      startCol,
      endCol,
      rows: selectedRows,
      columns: selectedColumns,
      columnIds: selectedColumnIds,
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
              if (!row) return rowValues;
              const entry = patchStore.getRowEntry(row.id);
              if (!entry) return rowValues;
              return rowValues.map((value, colOffset) => {
                const colId = ids[colOffset];
                return colId && Object.prototype.hasOwnProperty.call(entry.values, colId)
                  ? entry.values[colId]
                  : value;
              });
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
    isCellRangeDragging,
    handleCellMouseDown,
    handleCellMouseEnter,
    handleCellContextMenu,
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
