import { nextTick, type ShallowRef } from 'vue';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import { parseDelimitedGrid } from '@zchengfeng/s-table-core';
import type { BodyEditorNavigateDirection } from '../types';
import { decodeRowKey, isInternalColumn } from '../utils';
import type { BatchEditEntry } from '../hooks/data/useEditing';
import type { STableCellRangeApi, STableModel } from '../hooks';
import type { STableSetupContext } from './types';
import type { useDataState } from './useDataState';
import type { useView } from './useView';

const isNativeEditableTarget = (target: EventTarget | null): boolean =>
  Boolean(
    (target as Element | null)?.closest?.(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
    )
  );

type UseSpreadsheetEditingOptions<TData extends RowData> = {
  context: STableSetupContext<TData>;
  dataState: ReturnType<typeof useDataState<TData>>;
  tableModel: STableModel<TData>;
  cellRange: STableCellRangeApi<TData>;
  view: ReturnType<typeof useView<TData>>;
  scrollContainerRef: Readonly<ShallowRef<HTMLElement | null>>;
};

/**
 * 电子表格级导航与编辑交互编排：
 * - 虚拟窗口跨边界方向键与 Tab/Shift+Tab 单元格导航；
 * - 聚焦单元格 F2 / Enter / 直接键入字符进入编辑；
 * - Delete / Backspace 批量清空聚焦格或框选区域；
 * - 编辑态 Enter / Shift+Enter 上下切格、Tab / Shift+Tab 跳至下一个可编辑格；
 * - Ctrl/Cmd + V 解析 Excel / TSV 矩阵并单事务批量提交（1×1 单值自动平铺填满框选区）。
 */
export const useSpreadsheetEditing = <TData extends RowData>({
  context,
  dataState,
  tableModel,
  cellRange,
  view,
  scrollContainerRef,
}: UseSpreadsheetEditingOptions<TData>) => {
  /** 滚动到目标行/列后聚焦对应单元格。 */
  const focusCellElement = (rowIndex: number, columnIndex: number) => {
    const find = () =>
      scrollContainerRef.value?.querySelector<HTMLElement>(
        `:scope > table > tbody > tr > td[data-row-index="${rowIndex}"][data-col-index="${columnIndex}"][tabindex]`
      );
    const rendered = find();
    if (rendered) {
      rendered.focus();
      return;
    }
    const centerIndex = rowIndex - tableModel.topRows.value.length;
    if (
      centerIndex >= 0 &&
      centerIndex < tableModel.centerRows.value.length &&
      view.virtualEnabled.value
    ) {
      view.scrollToIndex(centerIndex);
    }
    const columnId = tableModel.visibleColumnIds.value[columnIndex];
    if (columnId && view.renderedColumns.value.length) view.scrollToColumn(columnId);
    nextTick(() => find()?.focus());
  };

  /** 虚拟窗口边缘：滚动到目标行/列后重新聚焦对应单元格。 */
  const navigateCell = (
    rowIndex: number,
    columnIndex: number,
    direction: 'up' | 'down' | 'left' | 'right'
  ): boolean => {
    const rows = tableModel.rows.value;
    const columns = tableModel.visibleColumnIds.value;
    const nextRow =
      direction === 'up' ? rowIndex - 1 : direction === 'down' ? rowIndex + 1 : rowIndex;
    const nextColumn =
      direction === 'left'
        ? columnIndex - 1
        : direction === 'right'
          ? columnIndex + 1
          : columnIndex;
    if (nextRow < 0 || nextRow >= rows.length || nextColumn < 0 || nextColumn >= columns.length) {
      return false;
    }
    focusCellElement(nextRow, nextColumn);
    return true;
  };

  /** Tab / Shift+Tab：按行优先顺序移动，跨行自动首尾衔接。 */
  const navigateTab = (rowIndex: number, columnIndex: number, backwards: boolean): boolean => {
    const rowCount = tableModel.rows.value.length;
    const columnCount = tableModel.visibleColumnIds.value.length;
    if (rowCount === 0 || columnCount === 0) return false;
    const nextFlat = rowIndex * columnCount + columnIndex + (backwards ? -1 : 1);
    if (nextFlat < 0 || nextFlat >= rowCount * columnCount) return false;
    const nextRow = Math.floor(nextFlat / columnCount);
    const nextColumn = nextFlat % columnCount;
    if (context.cellRangeSelection.value) cellRange.focusCell(nextRow, nextColumn);
    focusCellElement(nextRow, nextColumn);
    return true;
  };
  const {
    columnMap,
    canEditCell,
    canKeyboardEditCell,
    startCellEdit,
    startCellEditWithValue,
    commitBatchEdits,
  } = dataState;

  const getEmptyValueForColumn = (columnId: string): unknown => {
    const editor = columnMap.value.get(columnId)?.editor;
    if (editor === 'checkbox') return false;
    if (editor === 'number') return undefined;
    return '';
  };

  const handleStartKeyboardEdit = (
    row: Row<TableFeatures, TData>,
    columnId: string,
    initialValue?: string
  ): boolean => {
    if (!canKeyboardEditCell(row, columnId)) return false;
    const rowKey = decodeRowKey(row.id);
    return initialValue !== undefined
      ? startCellEditWithValue(rowKey, columnId, initialValue)
      : startCellEdit(rowKey, columnId);
  };

  const handleClearKeyboardEdit = (row: Row<TableFeatures, TData>, columnId: string): boolean => {
    const allRows = tableModel.rows.value;
    const visibleIds = tableModel.visibleColumnIds.value;
    const activeRange = cellRange.cellRange.value;
    const entries: BatchEditEntry[] = [];

    if (activeRange) {
      const minRow = Math.max(0, Math.min(activeRange.startRow, activeRange.endRow));
      const maxRow = Math.min(
        allRows.length - 1,
        Math.max(activeRange.startRow, activeRange.endRow)
      );
      const minCol = Math.max(0, Math.min(activeRange.startCol, activeRange.endCol));
      const maxCol = Math.min(
        visibleIds.length - 1,
        Math.max(activeRange.startCol, activeRange.endCol)
      );
      for (let r = minRow; r <= maxRow; r++) {
        const targetRow = allRows[r];
        if (!targetRow) continue;
        const values: Record<string, unknown> = {};
        let hasAny = false;
        for (let c = minCol; c <= maxCol; c++) {
          const colId = visibleIds[c];
          if (!colId || isInternalColumn(colId) || !canKeyboardEditCell(targetRow, colId)) continue;
          values[colId] = getEmptyValueForColumn(colId);
          hasAny = true;
        }
        if (hasAny) {
          entries.push({ rowKey: decodeRowKey(targetRow.id), values });
        }
      }
    }

    if (entries.length === 0) {
      if (!canKeyboardEditCell(row, columnId)) return false;
      entries.push({
        rowKey: decodeRowKey(row.id),
        values: { [columnId]: getEmptyValueForColumn(columnId) },
      });
    }

    commitBatchEdits(entries).catch(() => 0);
    return true;
  };

  const handleNavigateAfterCommit = (
    rowIndex: number,
    columnId: string,
    direction: BodyEditorNavigateDirection
  ) => {
    const allRows = tableModel.rows.value;
    const visibleIds = tableModel.visibleColumnIds.value;
    const colIndex = visibleIds.indexOf(columnId);
    if (colIndex < 0 || allRows.length === 0) return;

    if (direction === 'down' || direction === 'up') {
      const candidateRow = direction === 'down' ? rowIndex + 1 : rowIndex - 1;
      const targetRowIndex =
        candidateRow >= 0 && candidateRow < allRows.length ? candidateRow : rowIndex;
      if (context.cellRangeSelection.value) {
        cellRange.focusCell(targetRowIndex, colIndex);
      }
      focusCellElement(targetRowIndex, colIndex);
      return;
    }

    const step = direction === 'next-editable' ? 1 : -1;
    const totalCols = visibleIds.length;
    const totalCells = allRows.length * totalCols;
    let cursor = rowIndex * totalCols + colIndex + step;
    while (cursor >= 0 && cursor < totalCells) {
      const nextRowIndex = Math.floor(cursor / totalCols);
      const nextColIndex = cursor % totalCols;
      const nextRow = allRows[nextRowIndex];
      const nextColId = visibleIds[nextColIndex];
      if (nextRow && nextColId && !isInternalColumn(nextColId) && canEditCell(nextRow, nextColId)) {
        if (context.cellRangeSelection.value) {
          cellRange.focusCell(nextRowIndex, nextColIndex);
        }
        focusCellElement(nextRowIndex, nextColIndex);
        startCellEdit(decodeRowKey(nextRow.id), nextColId);
        return;
      }
      cursor += step;
    }
    focusCellElement(rowIndex, colIndex);
  };

  const resolvePasteValue = (columnId: string, rawText: string): unknown => {
    const editor = columnMap.value.get(columnId)?.editor;
    if (editor === 'number') {
      let trimmed = rawText.trim();
      if (trimmed === '') return undefined;
      // 还原防公式注入给负数/带符号数字添加的单引号前缀（如 '-50 → -50）。
      if (trimmed.length > 1 && trimmed[0] === "'" && (trimmed[1] === '-' || trimmed[1] === '+')) {
        trimmed = trimmed.slice(1);
      }
      const parsed = Number(trimmed);
      return Number.isFinite(parsed) ? parsed : trimmed;
    }
    if (editor === 'checkbox') {
      const normalized = rawText.trim().toLowerCase();
      return normalized === 'true' || normalized === '1' || normalized === 'yes';
    }
    return rawText;
  };

  /** 同步构建粘贴计划（供 @paste 决定是否 preventDefault 以及 pasteCellRange 复用）。 */
  const buildPastePlan = (text: string, eventTarget?: EventTarget | null) => {
    if (!text) return null;
    const matrix = parseDelimitedGrid(text, '\t');
    if (matrix.length === 0) return null;

    const allRows = tableModel.rows.value;
    const visibleIds = tableModel.visibleColumnIds.value;
    if (allRows.length === 0 || visibleIds.length === 0) return null;

    const activeRange = cellRange.cellRange.value;
    let anchorRow = -1;
    let anchorCol = -1;
    let rangeEndRow = -1;
    let rangeEndCol = -1;

    if (activeRange) {
      anchorRow = Math.min(activeRange.startRow, activeRange.endRow);
      rangeEndRow = Math.max(activeRange.startRow, activeRange.endRow);
      anchorCol = Math.min(activeRange.startCol, activeRange.endCol);
      rangeEndCol = Math.max(activeRange.startCol, activeRange.endCol);
    } else {
      const container = scrollContainerRef.value;
      const activeEl =
        (eventTarget as Element | null)?.closest?.<HTMLElement>(
          'td[data-row-index][data-col-index]'
        ) ??
        container?.ownerDocument.activeElement?.closest?.<HTMLElement>(
          'td[data-row-index][data-col-index]'
        );
      if (!activeEl || (container && !container.contains(activeEl))) return null;
      anchorRow = Number(activeEl.dataset.rowIndex);
      anchorCol = Number(activeEl.dataset.colIndex);
      rangeEndRow = anchorRow;
      rangeEndCol = anchorCol;
    }

    if (
      !Number.isInteger(anchorRow) ||
      !Number.isInteger(anchorCol) ||
      anchorRow < 0 ||
      anchorCol < 0 ||
      anchorRow >= allRows.length ||
      anchorCol >= visibleIds.length
    ) {
      return null;
    }

    // 从起点列向右收集可见业务列（跳过选择/序号/展开/拖拽等内部列，避免错列）。
    const businessCols: Array<{ id: string; index: number }> = [];
    let selectedBusinessCols = 0;
    for (let c = anchorCol; c < visibleIds.length; c++) {
      const colId = visibleIds[c]!;
      if (isInternalColumn(colId)) continue;
      businessCols.push({ id: colId, index: c });
      if (c <= rangeEndCol) selectedBusinessCols++;
    }
    if (businessCols.length === 0) return null;

    const srcRows = matrix.length;
    const srcCols = matrix.reduce((max, row) => Math.max(max, row.length), 0);
    if (srcCols === 0) return null;

    const rangeRowCount = rangeEndRow - anchorRow + 1;
    const targetRows = Math.min(allRows.length - anchorRow, Math.max(srcRows, rangeRowCount));
    const targetCols = Math.min(businessCols.length, Math.max(srcCols, selectedBusinessCols));

    const entries: BatchEditEntry[] = [];
    for (let r = 0; r < targetRows; r++) {
      const targetRow = allRows[anchorRow + r];
      if (!targetRow) break;
      const sourceRow = matrix[r % srcRows]!;
      const values: Record<string, unknown> = {};
      let hasAny = false;
      for (let c = 0; c < targetCols; c++) {
        const col = businessCols[c]!;
        if (!canEditCell(targetRow, col.id)) continue;
        const rawCell = sourceRow.length > 0 ? (sourceRow[c % sourceRow.length] ?? '') : '';
        values[col.id] = resolvePasteValue(col.id, rawCell);
        hasAny = true;
      }
      if (hasAny) entries.push({ rowKey: decodeRowKey(targetRow.id), values });
    }

    if (entries.length === 0) return null;
    return {
      entries,
      pastedRange: {
        startRow: anchorRow,
        endRow: anchorRow + targetRows - 1,
        startCol: businessCols[0]!.index,
        endCol: businessCols[targetCols - 1]!.index,
      },
    };
  };

  const applyPastePlan = async (plan: NonNullable<ReturnType<typeof buildPastePlan>>) => {
    const committed = await commitBatchEdits(plan.entries);
    if (committed > 0 && context.cellRangeSelection.value) {
      cellRange.setCellRange(plan.pastedRange);
    }
    return committed;
  };

  const handleCellRangePaste = (event: ClipboardEvent) => {
    if (event.defaultPrevented || !event.clipboardData || isNativeEditableTarget(event.target)) {
      return;
    }
    const text = event.clipboardData.getData('text/plain');
    const plan = buildPastePlan(text, event.target);
    if (!plan) return;
    event.preventDefault();
    applyPastePlan(plan).catch(() => 0);
  };

  const pasteCellRange = async (text?: string): Promise<number> => {
    let payload = text;
    if (payload === undefined) {
      const doc = context.rootRef.value?.ownerDocument;
      const clipboard =
        doc?.defaultView?.navigator?.clipboard ??
        (typeof navigator !== 'undefined' ? navigator.clipboard : undefined);
      if (typeof clipboard?.readText === 'function') {
        try {
          payload = (await clipboard.readText()) || cellRange.getLastCopiedText();
        } catch {
          payload = cellRange.getLastCopiedText();
        }
      } else {
        payload = cellRange.getLastCopiedText();
      }
    }
    const plan = payload ? buildPastePlan(payload) : null;
    return plan ? applyPastePlan(plan) : 0;
  };

  return {
    navigateCell,
    navigateTab,
    handleStartKeyboardEdit,
    handleClearKeyboardEdit,
    handleNavigateAfterCommit,
    handleCellRangePaste,
    pasteCellRange,
  };
};
