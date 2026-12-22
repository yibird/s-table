import type { Cell, RowData, TableFeatures } from '@tanstack/vue-table';
import type { STableCellRange } from '../../types';
import type { RenderItem } from './useRowRenderItems';

const CELL_RANGE_SELECTED = 1;
const CELL_RANGE_EDGE_TOP = 1 << 1;
const CELL_RANGE_EDGE_BOTTOM = 1 << 2;
const CELL_RANGE_EDGE_LEFT = 1 << 3;
const CELL_RANGE_EDGE_RIGHT = 1 << 4;
const CELL_RANGE_FOCUSED = 1 << 5;
const CELL_RANGE_OVERLAP_2 = 1 << 6;
const CELL_RANGE_OVERLAP_3 = 1 << 7;
const CELL_RANGE_OVERLAP_4 = 1 << 8;

const RANGE_CLASS_CACHE = new Map<number, Record<string, boolean>>();
const getRangeClassObject = (state: number): Record<string, boolean> => {
  let cached = RANGE_CLASS_CACHE.get(state);
  if (cached) return cached;
  cached = {
    's-table-cell-range-selected': Boolean(state & CELL_RANGE_SELECTED),
    's-table-cell-range-edge-top': Boolean(state & CELL_RANGE_EDGE_TOP),
    's-table-cell-range-edge-bottom': Boolean(state & CELL_RANGE_EDGE_BOTTOM),
    's-table-cell-range-edge-left': Boolean(state & CELL_RANGE_EDGE_LEFT),
    's-table-cell-range-edge-right': Boolean(state & CELL_RANGE_EDGE_RIGHT),
    's-table-cell-range-focused': Boolean(state & CELL_RANGE_FOCUSED),
    's-table-cell-range-selected-2': Boolean(state & CELL_RANGE_OVERLAP_2),
    's-table-cell-range-selected-3': Boolean(state & CELL_RANGE_OVERLAP_3),
    's-table-cell-range-selected-4': Boolean(state & CELL_RANGE_OVERLAP_4),
  };
  RANGE_CLASS_CACHE.set(state, cached);
  return cached;
};

/**
 * 单元格框选呈现缓存：把边界状态位组合为稳定类名对象，
 * 命中缓存时返回同一引用，避免无关的类名对象分配与组件 props 更新。
 */
type CellRangePresentation = {
  rowMemoKey: string;
  state: number;
  classes: Record<string, boolean>;
};

const EMPTY_RANGE_PRESENTATION: CellRangePresentation = {
  rowMemoKey: '',
  state: 0,
  classes: getRangeClassObject(0),
};

type CellRangePresentationOptions = {
  /** 当前框选范围（context ref 解包后的值）。 */
  getCellRange: () => STableCellRange | null;
  /** 多区间模式下全部 include 区间（单区间为空数组，走快速路径）。 */
  getCellSelectionRanges?: () => STableCellRange[];
  /** 获取列显示索引（多区间重叠与独立边界计算用）。 */
  getColumnIndex?: (columnId: string) => number;
  /** 是否启用框选；未启用时热路径完全不进入 range 计算。 */
  getCellRangeEnabled: () => boolean;
  /** 读取 TanStack 当前焦点角点；不物化整张选区。 */
  getFocusedCell: () => { rowId: string; columnId: string } | undefined;
};

/**
 * 框选呈现的纯计算模块：
 * 单区间直接复用 TanStack Cell API；多区间叠加 Surely Vue 风格的层级底色与各自独立外框。
 */
export const createCellRangePresentation = <TData extends RowData>({
  getCellRange,
  getCellSelectionRanges,
  getColumnIndex,
  getCellRangeEnabled,
  getFocusedCell,
}: CellRangePresentationOptions) => {
  const cellRangePresentationCache = new WeakMap<
    Cell<TableFeatures, TData>,
    CellRangePresentation
  >();

  const getCellRangePresentation = (
    cell: Cell<TableFeatures, TData>,
    item: RenderItem<TData>
  ): CellRangePresentation => {
    if (!getCellRange()) return EMPTY_RANGE_PRESENTATION;
    const cached = cellRangePresentationCache.get(cell);
    if (cached?.rowMemoKey === item.rangeMemoKey) return cached;
    if (!cell.getIsSelected()) {
      const presentation = { ...EMPTY_RANGE_PRESENTATION, rowMemoKey: item.rangeMemoKey };
      cellRangePresentationCache.set(cell, presentation);
      return presentation;
    }

    const multiRanges = getCellSelectionRanges?.();
    let state = CELL_RANGE_SELECTED;
    let depth = 0;
    if (multiRanges && multiRanges.length > 1 && getColumnIndex) {
      const r = item.index;
      const c = getColumnIndex(cell.column.id);
      for (let i = 0; i < multiRanges.length; i++) {
        const range = multiRanges[i]!;
        if (r < range.startRow || r > range.endRow || c < range.startCol || c > range.endCol) {
          continue;
        }
        depth++;
        if (r === range.startRow) state |= CELL_RANGE_EDGE_TOP;
        if (r === range.endRow) state |= CELL_RANGE_EDGE_BOTTOM;
        if (c === range.startCol) state |= CELL_RANGE_EDGE_LEFT;
        if (c === range.endCol) state |= CELL_RANGE_EDGE_RIGHT;
      }
      if (depth >= 4) state |= CELL_RANGE_OVERLAP_4;
      else if (depth === 3) state |= CELL_RANGE_OVERLAP_3;
      else if (depth === 2) state |= CELL_RANGE_OVERLAP_2;
    }
    if (depth === 0) {
      const edges = cell.getSelectionEdges();
      if (edges.top) state |= CELL_RANGE_EDGE_TOP;
      if (edges.bottom) state |= CELL_RANGE_EDGE_BOTTOM;
      if (edges.left) state |= CELL_RANGE_EDGE_LEFT;
      if (edges.right) state |= CELL_RANGE_EDGE_RIGHT;
    }

    if (cell.getIsFocused()) state |= CELL_RANGE_FOCUSED;
    const presentation = {
      rowMemoKey: item.rangeMemoKey,
      state,
      classes: getRangeClassObject(state),
    };
    cellRangePresentationCache.set(cell, presentation);
    return presentation;
  };

  const getRangeClasses = (cell: Cell<TableFeatures, TData>, item: RenderItem<TData>) =>
    getCellRangePresentation(cell, item).classes;

  /**
   * 生成某一行的框选渲染键。
   *
   * 框选拖动时仅起止边界行、新进入/离开的行需要失效；范围外行返回同一个空键，
   * 让同一覆盖范围内的 Cell 命中呈现缓存，避免重新读取选择边界。
   */
  const getRowRangeMemoKey = (rowIndex: number, rowId?: string): string => {
    // 未启用框选时不读取 currentRange，避免首次渲染触发 TanStack 范围派生计算。
    if (!getCellRangeEnabled()) return '';
    const range = getCellRange();
    if (!range) return '';
    const focused = getFocusedCell();
    const focusedColumn = focused && focused.rowId === rowId ? focused.columnId : '';

    const multiRanges = getCellSelectionRanges?.();
    if (multiRanges && multiRanges.length > 1) {
      let key = '';
      for (let i = 0; i < multiRanges.length; i++) {
        const item = multiRanges[i]!;
        if (rowIndex < item.startRow || rowIndex > item.endRow) continue;
        key += `${item.startCol}:${item.endCol}:${rowIndex === item.startRow ? 1 : 0}:${rowIndex === item.endRow ? 1 : 0}|`;
      }
      return key ? `m:${key}${focusedColumn}` : '';
    }

    const minRow = Math.min(range.startRow, range.endRow);
    const maxRow = Math.max(range.startRow, range.endRow);
    if (rowIndex < minRow || rowIndex > maxRow) return '';
    const minCol = Math.min(range.startCol, range.endCol);
    const maxCol = Math.max(range.startCol, range.endCol);
    // 焦点移动但矩形边界不变时，只让旧/新焦点所在行的 memo 失效，保留大选区的渲染收益。
    return `${minCol}:${maxCol}:${rowIndex === minRow ? 1 : 0}:${rowIndex === maxRow ? 1 : 0}:${focusedColumn}`;
  };

  return { getRangeClasses, getRowRangeMemoKey };
};
