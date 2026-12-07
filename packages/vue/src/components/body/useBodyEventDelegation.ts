import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type { BodyEventDispatcher, BodyEventMap } from '../../types';
import { escapeCssAttributeValue } from '../../utils/dom';

export type { BodyEventMap };

type BodyEventEmitter<TData extends RowData> = BodyEventDispatcher<TData>;

type BodyEventDelegationOptions<TData extends RowData> = {
  getRows: () => readonly Row<TableFeatures, TData>[];
  getColumnIndex: (columnId: string) => number;
  getKeyboardNavigation: () => boolean;
  getCellRangeEnabled: () => boolean;
  /** 当前框选活动单元格（TanStack 焦点角点）。 */
  getFocusedCell?: () => { rowId: string; columnId: string } | undefined;
  getDragRowFromIndex: () => number;
  consumeDragClick?: (event: MouseEvent) => boolean;
  onCellRangeMousedown: (rowId: string, columnId: string, event: MouseEvent) => void;
  onCellRangeMouseenter: (rowId: string, columnId: string, event: MouseEvent) => void;
  onCellRangeContextMenu?: (rowId: string, columnId: string) => void;
  onCellRangeSelectAll?: () => void;
  onCellRangeMove?: (direction: 'up' | 'down' | 'left' | 'right') => void;
  onCellRangeExtend?: (direction: 'up' | 'down' | 'left' | 'right') => void;
  onCellRangeExtendToEdge?: (direction: 'up' | 'down' | 'left' | 'right') => void;
  onCellRangeClear?: () => void;
  /** Tab / Shift+Tab：移动到下一个 / 上一个单元格，返回 false 时交给浏览器离开表格。 */
  onTabNavigate?: (rowIndex: number, columnIndex: number, backwards: boolean) => boolean;
  /** 虚拟窗口边缘没有相邻 DOM 时的跨窗口导航。 */
  onBoundaryNavigate?: (
    rowIndex: number,
    columnIndex: number,
    direction: 'up' | 'down' | 'left' | 'right'
  ) => boolean;
  /** 电子表格键盘进入编辑（F2 / Enter / 直接输入可见字符）；返回 true 表示已接管事件。 */
  onStartKeyboardEdit?: (
    row: Row<TableFeatures, TData>,
    columnId: string,
    initialValue?: string
  ) => boolean;
  /** Delete / Backspace 清空当前聚焦或框选的可编辑单元格；返回 true 表示已接管事件。 */
  onClearKeyboardEdit?: (row: Row<TableFeatures, TData>, columnId: string) => boolean;
  onRowDragOver: (rowIndex: number, event: DragEvent) => void;
  emit: BodyEventEmitter<TData>;
};

type EventRowHit<TData extends RowData> = {
  row: Row<TableFeatures, TData>;
  index: number;
  rowElement: HTMLElement;
};

type EventCellHit<TData extends RowData> = EventRowHit<TData> & {
  cellElement: HTMLTableCellElement;
  columnId: string;
  columnIndex: number;
};

const ROW_SELECTOR = '.s-table-row[data-row-index]';
const CELL_SELECTOR = 'td.s-table-cell[data-column-id]';
const INTERACTIVE_SELECTOR =
  'button,input,select,textarea,option,[contenteditable="true"],.s-checkbox-wrapper,.s-radio-wrapper,.s-table-drag-handle,[draggable="true"]';
const ARROW_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/**
 * 从事件目标向 tbody 方向单次向上遍历，找到第一个匹配选择器的元素，
 * 并校验其直接归属当前委托的 tbody（嵌套表格内的同结构元素被跳过）。
 * 相比「closest(selector) + closest('tbody')」两次完整遍历，只在命中元素时
 * 补一次浅层归属校验，hover 高频路径的 DOM 遍历量明显下降。
 */
const findOwnedElement = <TElement extends Element>(
  target: EventTarget | null,
  selector: string,
  body: EventTarget | null
): TElement | undefined => {
  if (!(target instanceof Element) || !(body instanceof Element)) return undefined;
  let element: Element | null = target;
  let match: Element | undefined;
  while (element && element !== body) {
    if (element.matches(selector)) {
      match = element;
      break;
    }
    element = element.parentElement;
  }
  return match && match.closest('tbody') === body ? (match as TElement) : undefined;
};

/**
 * 将 Body 的 DOM 事件集中委托到 tbody。读取输入时使用 getter，确保处理器始终消费最新 props/context，
 * 同时避免为每个可见行和单元格创建监听器与闭包。
 *
 * 命中结果（行/格元素引用）在处理器内复用：mouseover/mouseout 不再重复遍历父链，
 * click/dblclick/contextmenu 的行+格双派发共享同一次命中。
 */
export const useBodyEventDelegation = <TData extends RowData>(
  options: BodyEventDelegationOptions<TData>
) => {
  const getEventRow = (event: Event): EventRowHit<TData> | undefined => {
    const rowElement = findOwnedElement<HTMLElement>(
      event.target,
      ROW_SELECTOR,
      event.currentTarget
    );
    if (!rowElement) return undefined;
    const index = Number(rowElement.dataset.rowIndex);
    if (!Number.isInteger(index)) return undefined;
    const row = options.getRows()[index];
    return row ? { row, index, rowElement } : undefined;
  };

  const getEventCell = (
    event: Event,
    hit: EventRowHit<TData> | undefined = getEventRow(event)
  ): EventCellHit<TData> | undefined => {
    if (!hit) return undefined;
    const cellElement = findOwnedElement<HTMLTableCellElement>(
      event.target,
      CELL_SELECTOR,
      event.currentTarget
    );
    if (!cellElement) return undefined;
    const columnId = cellElement.dataset.columnId;
    if (!columnId) return undefined;
    const datasetIndex = Number(cellElement.dataset.colIndex);
    return {
      ...hit,
      cellElement,
      columnId,
      columnIndex: Number.isFinite(datasetIndex) ? datasetIndex : options.getColumnIndex(columnId),
    };
  };

  /** 将 DOM 焦点同步到当前框选锚点格，避免 mousedown.preventDefault 或键盘扩展后焦点滞留在选区外。 */
  const syncBodyCellFocus = (
    bodyElement: HTMLElement | null,
    syncOptions: { fallbackCell?: HTMLElement | null; preventScroll?: boolean } = {}
  ): boolean => {
    if (!options.getKeyboardNavigation()) return false;
    const focused = options.getCellRangeEnabled() ? options.getFocusedCell?.() : undefined;
    const focusedElement = focused
      ? bodyElement?.querySelector<HTMLElement>(
          `td[data-row-id="${escapeCssAttributeValue(focused.rowId)}"][data-column-id="${escapeCssAttributeValue(focused.columnId)}"][tabindex]`
        )
      : undefined;
    const targetCell = focusedElement ?? syncOptions.fallbackCell;
    if (!targetCell) return false;
    if (targetCell.ownerDocument.activeElement !== targetCell) {
      targetCell.focus(syncOptions.preventScroll ? { preventScroll: true } : undefined);
    }
    return true;
  };

  const handleBodyMousedown = (event: MouseEvent) => {
    if (!options.getCellRangeEnabled()) return;
    // 仅鼠标左键发起框选，右键/中键不覆盖已有选区。
    if (event.button !== 0) return;
    const target = event.target as Element | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) return;
    const cell = getEventCell(event);
    if (!cell) return;
    event.preventDefault();
    options.onCellRangeMousedown(cell.row.id, cell.columnId, event);
    // mousedown 阻止默认行为会阻断浏览器转移焦点；立即将 DOM 焦点同步到活动选区锚点，
    // 防止拖拽期间或松手落在表体/控件外时旧单元格残留 :focus-visible 蓝框。
    syncBodyCellFocus(event.currentTarget as HTMLElement | null, { preventScroll: true });
  };

  /** click/dblclick/contextmenu 共用的「行 + 格」双派发路径。 */
  const emitRowAndCell = (
    event: MouseEvent,
    emitRow: (hit: EventRowHit<TData>) => void,
    emitCell: (cell: EventCellHit<TData>) => void
  ) => {
    const hit = getEventRow(event);
    if (!hit) return;
    emitRow(hit);
    const cell = getEventCell(event, hit);
    if (cell) emitCell(cell);
  };

  const handleBodyClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const isDragHandle = Boolean(target?.closest('.s-table-drag-handle'));
    const dragClick = options.consumeDragClick?.(event) ?? false;
    const suppressSelection = isDragHandle || dragClick || options.getDragRowFromIndex() >= 0;
    emitRowAndCell(
      event,
      (hit) => options.emit('rowClick', hit.row, hit.index, event),
      (cell) =>
        options.emit('cellClick', cell.row, cell.columnId, cell.index, cell.columnIndex, event)
    );
    if (
      !suppressSelection &&
      options.getKeyboardNavigation() &&
      !target?.closest('input,button,select,textarea,a')
    ) {
      // 框选激活时 DOM 焦点跟随 TanStack 的活动单元格：
      // Shift+Click / 拖拽只移动范围角点，不应把焦点留在范围外的点击格上。
      syncBodyCellFocus(event.currentTarget as HTMLElement | null, {
        fallbackCell: target?.closest<HTMLElement>('td[tabindex]'),
      });
    }
  };

  const handleBodyDblclick = (event: MouseEvent) => {
    emitRowAndCell(
      event,
      (hit) => options.emit('rowDoubleClick', hit.row, hit.index, event),
      (cell) =>
        options.emit(
          'cellDoubleClick',
          cell.row,
          cell.columnId,
          cell.index,
          cell.columnIndex,
          event
        )
    );
  };

  const handleBodyContextmenu = (event: MouseEvent) => {
    emitRowAndCell(
      event,
      (hit) => options.emit('rowContextMenu', hit.row, hit.index, event),
      (cell) => {
        if (options.getCellRangeEnabled()) {
          options.onCellRangeContextMenu?.(cell.row.id, cell.columnId);
          syncBodyCellFocus(event.currentTarget as HTMLElement | null, { preventScroll: true });
        }
        options.emit(
          'cellContextMenu',
          cell.row,
          cell.columnId,
          cell.index,
          cell.columnIndex,
          event
        );
      }
    );
  };

  const handleBodyDragover = (event: DragEvent) => {
    if (options.getDragRowFromIndex() < 0) return;
    const hit = getEventRow(event);
    if (hit) options.onRowDragOver(hit.index, event);
  };

  const handleBodyHoverBoundary = (
    event: MouseEvent,
    rowEvent: 'rowMouseEnter' | 'rowMouseLeave',
    cellEvent: 'cellMouseEnter' | 'cellMouseLeave',
    notifyRangeEnter: boolean
  ) => {
    const hit = getEventRow(event);
    const relatedRow = findOwnedElement<Element>(
      event.relatedTarget,
      ROW_SELECTOR,
      event.currentTarget
    );
    if (hit && relatedRow !== hit.rowElement) {
      options.emit(rowEvent, hit.row, hit.index, event);
    }
    const cell = getEventCell(event, hit);
    if (!cell) return;
    const relatedCell = findOwnedElement<Element>(
      event.relatedTarget,
      CELL_SELECTOR,
      event.currentTarget
    );
    if (relatedCell === cell.cellElement) return;
    options.emit(cellEvent, cell.row, cell.columnId, cell.index, cell.columnIndex, event);
    if (notifyRangeEnter && options.getCellRangeEnabled()) {
      options.onCellRangeMouseenter(cell.row.id, cell.columnId, event);
    }
  };

  const handleBodyMouseover = (event: MouseEvent) =>
    handleBodyHoverBoundary(event, 'rowMouseEnter', 'cellMouseEnter', true);

  const handleBodyMouseout = (event: MouseEvent) =>
    handleBodyHoverBoundary(event, 'rowMouseLeave', 'cellMouseLeave', false);

  const handleBodyKeydown = (event: KeyboardEvent) => {
    const cell = getEventCell(event);
    if (!cell) return;
    options.emit('cellKeyDown', cell.row, cell.columnId, cell.index, cell.columnIndex, event);
    if (event.defaultPrevented) return;
    if (!options.getKeyboardNavigation()) return;
    // 单元格内部的按钮、输入框和业务编辑器拥有自己的键盘交互。
    if (event.target !== cell.cellElement || cell.cellElement.isContentEditable) return;

    // 电子表格键盘编辑入口：F2 / Enter 保留原值编辑，Delete / Backspace 清空，
    // 直接键入可见字符覆写进入编辑（仅在非修饰键、非组合输入法且单元格允许键盘编辑时生效）。
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === 'F2' || event.key === 'Enter') {
        if (options.onStartKeyboardEdit?.(cell.row, cell.columnId)) {
          event.preventDefault();
          return;
        }
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (options.onClearKeyboardEdit?.(cell.row, cell.columnId)) {
          event.preventDefault();
          return;
        }
      } else if (event.key.length === 1 && !event.isComposing && event.key !== ' ') {
        if (options.onStartKeyboardEdit?.(cell.row, cell.columnId, event.key)) {
          event.preventDefault();
          return;
        }
      }
    }

    if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (options.getCellRangeEnabled()) {
        if (options.onTabNavigate?.(cell.index, cell.columnIndex, event.shiftKey))
          event.preventDefault();
      } else if (
        !event.shiftKey &&
        cell.cellElement ===
          (event.currentTarget as HTMLElement).querySelector('td[data-column-id][tabindex]')
      ) {
        // 从滚动容器进入时已聚焦首格；普通表格继续访问被跳过的表头控件，不逐格拦截 Tab。
        const headerControl = cell.cellElement
          .closest('table')
          ?.tHead?.querySelector<HTMLElement>(
            'button:not(:disabled), [tabindex="0"], input:not(:disabled), a[href]'
          );
        if (headerControl) {
          event.preventDefault();
          headerControl.focus();
        }
      }
      return;
    }

    // 框选快捷键：Ctrl/Cmd+A、Escape、方向键移动 / 扩展 / 延伸到边界。
    if (options.getCellRangeEnabled()) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        options.onCellRangeSelectAll?.();
        return;
      }
      if (event.key === 'Escape') {
        options.onCellRangeClear?.();
        return;
      }
      if (ARROW_KEYS.has(event.key)) {
        const direction =
          event.key === 'ArrowUp'
            ? 'up'
            : event.key === 'ArrowDown'
              ? 'down'
              : event.key === 'ArrowLeft'
                ? 'left'
                : 'right';
        if (event.shiftKey) {
          event.preventDefault();
          if (event.ctrlKey || event.metaKey) {
            options.onCellRangeExtendToEdge?.(direction);
          } else {
            options.onCellRangeExtend?.(direction);
          }
          syncBodyCellFocus(event.currentTarget as HTMLElement | null);
          return;
        }
        if (!event.ctrlKey && !event.metaKey && !event.altKey) {
          options.onCellRangeMove?.(direction);
          if (syncBodyCellFocus(event.currentTarget as HTMLElement | null)) {
            event.preventDefault();
            return;
          }
        }
      }
    }

    if (!ARROW_KEYS.has(event.key)) return;

    const current = findOwnedElement<HTMLTableCellElement>(
      event.target,
      'td[tabindex]',
      event.currentTarget
    );
    const currentRow = current?.closest('tr.s-table-row');
    if (!current || !currentRow) return;
    const currentColumnIndex = Number(current.dataset.colIndex);
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    let candidate: Element | null = null;
    if (horizontal) {
      candidate =
        event.key === 'ArrowLeft' ? current.previousElementSibling : current.nextElementSibling;
      while (candidate && !candidate.matches('td[data-column-id][tabindex]')) {
        candidate =
          event.key === 'ArrowLeft'
            ? candidate.previousElementSibling
            : candidate.nextElementSibling;
      }
      // 横向虚拟化时窗口外列不在 DOM 中，DOM 相邻节点可能直接是左右固定列。
      // 索引不连续说明中间还有未渲染列，应交给表格层滚动并重新聚焦，避免整段跳过。
      if (candidate && Number.isFinite(currentColumnIndex)) {
        const candidateColumnIndex = Number((candidate as HTMLElement).dataset.colIndex);
        if (
          Number.isFinite(candidateColumnIndex) &&
          Math.abs(candidateColumnIndex - currentColumnIndex) > 1
        ) {
          candidate = null;
        }
      }
    } else {
      const currentRowIndex = Number(currentRow.getAttribute('data-row-index'));
      const delta = event.key === 'ArrowUp' ? -1 : 1;
      const bodyElement = event.currentTarget as HTMLElement | null;
      let nextRow: Element | null = Number.isInteger(currentRowIndex)
        ? (bodyElement?.querySelector(
            `tr.s-table-row[data-row-index="${currentRowIndex + delta}"]`
          ) ?? null)
        : null;
      if (!nextRow) {
        nextRow =
          event.key === 'ArrowUp'
            ? currentRow.previousElementSibling
            : currentRow.nextElementSibling;
        while (nextRow && !nextRow.matches('tr.s-table-row')) {
          nextRow =
            event.key === 'ArrowUp' ? nextRow.previousElementSibling : nextRow.nextElementSibling;
        }
      }
      const columnId = current.dataset.columnId;
      if (columnId) {
        candidate =
          nextRow?.querySelector(
            `td[data-column-id="${escapeCssAttributeValue(columnId)}"][tabindex]`
          ) ?? null;
      }
    }
    const focusTarget = candidate?.matches('[tabindex]') ? (candidate as HTMLElement) : undefined;
    if (!focusTarget) {
      // 虚拟滚动下相邻行/列可能不在 DOM 中，交给表格层滚动并重新聚焦。
      const rowIndex = Number(currentRow.getAttribute('data-row-index'));
      const columnIndex = Number(current.dataset.colIndex);
      if (
        Number.isFinite(rowIndex) &&
        Number.isFinite(columnIndex) &&
        options.onBoundaryNavigate?.(
          rowIndex,
          columnIndex,
          event.key === 'ArrowUp'
            ? 'up'
            : event.key === 'ArrowDown'
              ? 'down'
              : event.key === 'ArrowLeft'
                ? 'left'
                : 'right'
        )
      ) {
        event.preventDefault();
      }
      return;
    }
    event.preventDefault();
    focusTarget.focus();
  };

  return {
    handleBodyClick,
    handleBodyContextmenu,
    handleBodyDblclick,
    handleBodyDragover,
    handleBodyKeydown,
    handleBodyMousedown,
    handleBodyMouseout,
    handleBodyMouseover,
  };
};
