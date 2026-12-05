import { computed, toRef } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import { serializeRangeBlock, decodeRowKey, getCachedCell } from '../utils';
import { useCellRange } from '../hooks';
import type {
  STableCellRange,
  STableCellRangeCopyEvent,
  STableCopyOptions,
  STableRowKey,
} from '../types';
import type { useColumnState } from './useColumnState';
import type { useDataState } from './useDataState';
import type { useTableModel } from './useTableModel';
import type { STableSetupContext } from './types';

/**
 * 单元格框选桥接层：TanStack cellSelectionFeature 状态 → 公开范围 / 剪贴板 / 行点击。
 */
export const useCellRangeBridge = <TData extends RowData>(
  context: STableSetupContext<TData>,
  dataState: ReturnType<typeof useDataState<TData>>,
  tableModel: ReturnType<typeof useTableModel<TData>>,
  columnState: ReturnType<typeof useColumnState<TData>>
) => {
  const { props, cellRangeSelection, dataSource, rowKey, tree, rowSelection, emit } = context;
  const { toggleRows } = dataState;
  const { table, rows, cellSelectionState } = tableModel;
  const { getColumnById } = columnState;

  /**
   * 对外派发一次完整框选结果。范围计算由 TanStack 完成，这里只按现有公开契约补充行数据。
   */
  const emitCellRangeSelection = (range: STableCellRange) => {
    emit('cellRangeChange', range);
    const minRow = Math.min(range.startRow, range.endRow);
    const maxRow = Math.max(range.startRow, range.endRow);
    const records: TData[] = [];
    const rowKeysToToggle: STableRowKey[] | undefined =
      cellRangeSelection.value?.toggleRowSelection === true &&
      rowSelection.value &&
      rowSelection.value.type !== 'radio'
        ? []
        : undefined;
    for (let index = minRow; index <= maxRow; index++) {
      const row = rows.value[index];
      if (!row) continue;
      records.push(row.original);
      rowKeysToToggle?.push(decodeRowKey(row.id));
    }
    if (rowKeysToToggle?.length) toggleRows(rowKeysToToggle);
    emit('cellRangeSelect', range, records);
  };

  // 单元格框选：状态、成员关系和边界均由 TanStack cellSelectionFeature 托管。
  // 清除订阅原始数据源引用；hook 内部按行 key 集合比较，数据重建但行未增删时不清空框选。
  const {
    currentRange: cellRange,
    isDragging: isCellRangeDragging,
    handleCellMouseDown,
    handleCellMouseEnter,
    clearRange: clearCellRange,
  } = useCellRange<TData>({
    table,
    enabled: toRef(() => cellRangeSelection.value !== undefined),
    cellSelectionState,
    rows,
    cellRangeSelection,
    dataSource,
    rowKey,
    tree,
    onSelectionEnd: emitCellRangeSelection,
    onRangeClear: () => emit('cellRangeChange', null),
  });

  // TanStack 将焦点角点与选区一起存储；直接读取最后一个 range 的 anchor，避免调用
  // getFocusedCell() 时为返回完整 Cell 物化整行全部列，尤其不能破坏横向虚拟化的收益。
  // 这里只投影两个字符串坐标，同时让框选焦点在同一矩形内移动时只刷新旧/新焦点所在行。
  const focusedCell = computed<{ rowId: string; columnId: string } | undefined>(() => {
    const range = cellSelectionState.value.at(-1);
    return range ? { rowId: range.anchorRowId, columnId: range.anchorColumnId } : undefined;
  });

  // 两个公开查询入口共享同一份不可变快照，避免调用方修改内部响应式对象。
  const getCellRangeSnapshot = () => (cellRange.value ? { ...cellRange.value } : null);

  // ==================== 多区间 API ====================
  /** 按固定列分组后的视觉顺序获取全部可见叶子列。 */
  const getDisplayColumns = () => [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
  const getColumnIdByIndex = (columnIndex: number) => getDisplayColumns()[columnIndex]?.id;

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

  /** 获取全部公开区间快照。 */
  const getCellRanges = (): STableCellRange[] =>
    table
      .getCellSelectionBounds()
      .map(toPublicRange)
      .filter((range): range is STableCellRange => range !== null);

  const toSelectionRange = (range: STableCellRange) => {
    const startRow = rows.value[Math.min(range.startRow, range.endRow)];
    const endRow = rows.value[Math.max(range.startRow, range.endRow)];
    const startColumnId = getColumnIdByIndex(Math.min(range.startCol, range.endCol));
    const endColumnId = getColumnIdByIndex(Math.max(range.startCol, range.endCol));
    if (!startRow || !endRow || !startColumnId || !endColumnId) return undefined;
    return {
      anchorRowId: startRow.id,
      anchorColumnId: startColumnId,
      focusRowId: endRow.id,
      focusColumnId: endColumnId,
    };
  };

  /** 设置区间；mode 支持 replace / include / exclude。 */
  const setCellRange = (
    range: STableCellRange | null,
    options: { mode?: 'replace' | 'include' | 'exclude' } = {}
  ): boolean => {
    if (range === null) {
      clearCellRange();
      return true;
    }
    const selection = toSelectionRange(range);
    if (!selection) return false;
    table.selectCellRange(selection, { mode: options.mode ?? 'replace' });
    emit('cellRangeChange', range);
    return true;
  };

  const addCellRange = (
    range: STableCellRange,
    options: { mode?: 'include' | 'exclude' } = {}
  ): boolean => setCellRange(range, { mode: options.mode ?? 'include' });

  /** 清除全部区间，或按下标清除单个区间。 */
  const clearCellRangeAt = (index?: number) => {
    if (index === undefined) {
      clearCellRange();
      return;
    }
    table.setCellSelection((previous) => previous.filter((_, current) => current !== index));
  };

  /** 聚焦单个单元格（同时建立单格选区）。 */
  const focusCell = (rowIndex: number, columnIndex: number): boolean =>
    setCellRange({
      startRow: rowIndex,
      endRow: rowIndex,
      startCol: columnIndex,
      endCol: columnIndex,
    });

  /** 全选当前行模型中的可选单元格。 */
  const selectAllCellRange = () => {
    if (!cellRangeSelection.value) return;
    table.selectAllCells();
    const active = cellRange.value;
    if (active) emit('cellRangeChange', active);
  };

  /** 方向键：将选区折叠为相邻单元格。 */
  const moveCellRange = (direction: 'up' | 'down' | 'left' | 'right') => {
    if (!cellRangeSelection.value) return;
    table.moveCellSelection(direction);
    const active = cellRange.value;
    if (active) emit('cellRangeChange', active);
  };

  /** Shift+方向键：扩展当前区间，并同步公开的范围变化事件。 */
  const extendCellRange = (direction: 'up' | 'down' | 'left' | 'right') => {
    if (!cellRangeSelection.value) return;
    table.extendCellSelection(direction);
    const active = cellRange.value;
    if (active) emit('cellRangeChange', active);
  };

  /** Ctrl/Cmd+Shift+方向键：把活动区间扩展到该方向最后一个可选中单元格。 */
  const extendCellRangeToEdge = (direction: 'up' | 'down' | 'left' | 'right') => {
    const range = cellSelectionState.value.at(-1);
    if (!cellRangeSelection.value || !range) return;
    const renderedRows = rows.value;
    if (renderedRows.length === 0) return;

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
    const active = cellRange.value;
    if (active) emit('cellRangeChange', active);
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
    const displayIds = tableModel.visibleColumnIds.value;
    const all = options.ranges === 'all';
    const blocks: string[] = [];
    let columnIds: readonly string[] = [];
    for (let i = all ? 0 : bounds.length - 1; i >= 0 && i < bounds.length; i++) {
      const region = bounds[i]!;
      const grid = grids[i];
      const range = toPublicRange(region);
      if (!grid || !range) continue;
      const ids = displayIds.slice(region.minColumnIndex, region.maxColumnIndex + 1);
      const block = serializeRangeBlock(
        range,
        ids,
        grid,
        options,
        source,
        (id) => getColumnById(id)?.header,
        cellRangeSelection.value?.formatRangeCellText
      );
      blocks.push(block.text);
      columnIds = all ? ids : block.columnIds;
    }
    return blocks.length
      ? { range: { ...active }, text: blocks.join('\r\n\r\n'), columnIds, source, nativeEvent }
      : null;
  };

  /**
   * Vue 的 emit 不会返回监听器结果，因此可取消监听器声明为 onCellRangeCopy callback prop；
   * 模板仍可使用标准的 `@cell-range-copy`，组件内部则直接调用它来读取 `false`。
   */
  const canCopyCellRange = (payload: STableCellRangeCopyEvent) =>
    props.onCellRangeCopy?.(payload) !== false;

  const isEditableCopyTarget = (target: EventTarget | null) =>
    Boolean(
      (target as Element | null)?.closest?.(
        'input, textarea, [contenteditable]:not([contenteditable="false"])'
      )
    );

  /** 将当前框选写入系统剪贴板，并返回生成的文本。 */
  const copyCellRange = async (options: STableCopyOptions = {}): Promise<string> => {
    const payload = serializeCellRange(options, 'api');
    if (!payload) return '';
    if (!canCopyCellRange(payload)) return '';
    if (options.writeToClipboard !== false && typeof navigator !== 'undefined') {
      await navigator.clipboard?.writeText?.(payload.text);
    }
    return payload.text;
  };

  /**
   * 接管浏览器原生 copy 事件可同步写入 ClipboardEvent，无需额外剪贴板权限。
   * 编辑器内的文本选择不属于表格框选，继续交由浏览器处理。
   */
  const handleCellRangeCopy = (event: ClipboardEvent) => {
    if (event.defaultPrevented || !event.clipboardData || isEditableCopyTarget(event.target))
      return;
    const payload = serializeCellRange({}, 'clipboard', event);
    if (!payload) return;

    const allowed = canCopyCellRange(payload) && !event.defaultPrevented;
    if (!allowed) return;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', payload.text);
  };

  /** 普通表格单元格没有浏览器文本选区时不会稳定触发 copy，因此快捷键需显式写入剪贴板。 */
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
    // 非安全上下文等没有 async clipboard 的环境，把此次快捷键交回原生 copy 事件。
    const clipboard = context.rootRef.value?.ownerDocument.defaultView?.navigator.clipboard;
    if (typeof clipboard?.writeText !== 'function') return;
    const payload = serializeCellRange({}, 'keyboard', event);
    if (!payload || !canCopyCellRange(payload) || event.defaultPrevented) return;
    event.preventDefault();
    clipboard.writeText(payload.text).catch(() => undefined);
  };
  return {
    cellRange,
    isCellRangeDragging,
    handleCellMouseDown,
    handleCellMouseEnter,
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
    handleCellRangeCopy,
    handleCellRangeCopyShortcut,
  };
};
