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
  /** 焦点进入某个单元格时把框选锚点同步到该格（键盘 Tab 进入、程序化 focus 等场景）。 */
  onCellRangeFocus?: (rowId: string, columnId: string) => void;
  onCellRangeContextMenu?: (rowId: string, columnId: string) => void;
  onCellRangeSelectAll?: () => void;
  onCellRangeMove?: (direction: CellRangeDirection) => void;
  onCellRangeExtend?: (direction: CellRangeDirection) => void;
  onCellRangeExtendToEdge?: (direction: CellRangeDirection) => void;
  onCellRangeClear?: () => void;
  /** Tab / Shift+Tab：移动到下一个 / 上一个单元格，返回 false 时交给浏览器离开表格。 */
  onTabNavigate?: (rowIndex: number, columnIndex: number, backwards: boolean) => boolean;
  /** 虚拟窗口边缘没有相邻 DOM 时的跨窗口导航。 */
  onBoundaryNavigate?: (
    rowIndex: number,
    columnIndex: number,
    direction: CellRangeDirection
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

/** 框选 / 键盘导航共用的四个方向；TanStack 与 DOM 寻路都消费同一套字面量。 */
type CellRangeDirection = 'up' | 'down' | 'left' | 'right';

/**
 * 方向键到方向名的唯一映射表。
 * 旧实现把同一组三元表达式在三个位置各写一遍，改方向语义容易漏改；
 * 现在所有方向判定都从这里取，值类型显式包含 `undefined`，
 * 让「非方向键」在类型层面就是可见的分支，而不是靠 `ARROW_KEYS` 集合二次判断。
 */
const ARROW_KEY_DIRECTIONS: Readonly<Record<string, CellRangeDirection | undefined>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** 读取方向键对应的方向名；非方向键返回 undefined。 */
const getArrowDirection = (key: string): CellRangeDirection | undefined =>
  ARROW_KEY_DIRECTIONS[key];

/** 事件未携带 Ctrl / Cmd / Alt 修饰键（电子表格快捷键的基础前提）。 */
const hasNoCommandModifier = (event: KeyboardEvent) =>
  !event.ctrlKey && !event.metaKey && !event.altKey;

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

  /**
   * 键盘 Tab 进入表格、或调用方用 `focus()` 直接聚焦某个单元格时，DOM 焦点会先于
   * TanStack 框选状态移动。若两者不一致，方向键会以「旧锚点」为基准移动，表现为
   * 焦点与高亮分叉（按右方向键后焦点跳到上一次选区附近）。
   * 这里在 focusin 时把锚点收敛到当前聚焦格，保证方向键始终相对可见焦点移动。
   */
  const handleBodyFocusin = (event: FocusEvent) => {
    if (!options.getCellRangeEnabled() || !options.getKeyboardNavigation()) return;
    const cell = getEventCell(event);
    if (!cell) return;
    // 只处理「单元格本体」获得焦点：勾选框、行内编辑器、操作按钮等交互控件
    // 有自己的语义，不应因为获得焦点就重置框选。
    if (event.target !== cell.cellElement) return;
    const focused = options.getFocusedCell?.();
    if (focused && focused.rowId === cell.row.id && focused.columnId === cell.columnId) return;
    options.onCellRangeFocus?.(cell.row.id, cell.columnId);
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

  /** 沿同一行向指定方向查找下一个可聚焦单元格（跳过无 tabindex 的占位格）。 */
  const stepSiblingCell = (cell: Element, direction: 'left' | 'right'): Element | null => {
    let candidate: Element | null =
      direction === 'left' ? cell.previousElementSibling : cell.nextElementSibling;
    while (candidate && !candidate.matches('td[data-column-id][tabindex]')) {
      candidate =
        direction === 'left' ? candidate.previousElementSibling : candidate.nextElementSibling;
    }
    return candidate;
  };

  /** 沿 tbody 向指定方向查找下一个数据行（跳过非 `.s-table-row` 的辅助行）。 */
  const stepSiblingRow = (row: Element, direction: 'up' | 'down'): Element | null => {
    let candidate: Element | null =
      direction === 'up' ? row.previousElementSibling : row.nextElementSibling;
    while (candidate && !candidate.matches('tr.s-table-row')) {
      candidate =
        direction === 'up' ? candidate.previousElementSibling : candidate.nextElementSibling;
    }
    return candidate;
  };

  /** 横向寻路：优先走 DOM 兄弟节点，索引不连续时判定为跨虚拟窗口。 */
  const findHorizontalNeighbor = (
    current: HTMLTableCellElement,
    direction: 'left' | 'right',
    currentColumnIndex: number
  ): Element | null => {
    const candidate = stepSiblingCell(current, direction);
    // 横向虚拟化时窗口外列不在 DOM 中，DOM 相邻节点可能直接是左右固定列。
    // 索引不连续说明中间还有未渲染列，应交给表格层滚动并重新聚焦，避免整段跳过。
    if (candidate && Number.isFinite(currentColumnIndex)) {
      const candidateColumnIndex = Number((candidate as HTMLElement).dataset.colIndex);
      if (
        Number.isFinite(candidateColumnIndex) &&
        Math.abs(candidateColumnIndex - currentColumnIndex) > 1
      ) {
        return null;
      }
    }
    return candidate;
  };

  /** 纵向寻路：先按 `data-row-index` 精确定位，缺失时退回 DOM 兄弟行。 */
  const findVerticalNeighbor = (
    bodyElement: HTMLElement | null,
    current: HTMLTableCellElement,
    currentRow: Element,
    direction: 'up' | 'down'
  ): Element | null => {
    const currentRowIndex = Number(currentRow.getAttribute('data-row-index'));
    const delta = direction === 'up' ? -1 : 1;
    const indexedRow: Element | null = Number.isInteger(currentRowIndex)
      ? (bodyElement?.querySelector(
          `tr.s-table-row[data-row-index="${currentRowIndex + delta}"]`
        ) ?? null)
      : null;
    const nextRow = indexedRow ?? stepSiblingRow(currentRow, direction);
    const columnId = current.dataset.columnId;
    if (!columnId) return null;
    return (
      nextRow?.querySelector(
        `td[data-column-id="${escapeCssAttributeValue(columnId)}"][tabindex]`
      ) ?? null
    );
  };

  /**
   * 电子表格键盘编辑入口：F2 / Enter 保留原值编辑，Delete / Backspace 清空，
   * 直接键入可见字符覆写进入编辑（仅在非修饰键、非组合输入法且单元格允许键盘编辑时生效）。
   * 返回 true 表示已接管事件。
   */
  const tryStartKeyboardEdit = (event: KeyboardEvent, cell: EventCellHit<TData>): boolean => {
    if (!hasNoCommandModifier(event)) return false;
    if (event.key === 'F2' || event.key === 'Enter') {
      return Boolean(options.onStartKeyboardEdit?.(cell.row, cell.columnId));
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      return Boolean(options.onClearKeyboardEdit?.(cell.row, cell.columnId));
    }
    // 单字符键（排除空格，避免吞掉页面滚动）以该字符作为初始值覆写进入编辑。
    if (event.key.length === 1 && !event.isComposing && event.key !== ' ') {
      return Boolean(options.onStartKeyboardEdit?.(cell.row, cell.columnId, event.key));
    }
    return false;
  };

  /**
   * Tab / Shift+Tab 处理。
   * 框选模式下逐格接管；普通表格只在焦点仍停在首格时把 Tab 交还表头控件，
   * 不逐格拦截 Tab，保证表头控件仍可被键盘访问。
   */
  const handleTabKey = (event: KeyboardEvent, cell: EventCellHit<TData>) => {
    if (!hasNoCommandModifier(event)) return;
    if (options.getCellRangeEnabled()) {
      if (options.onTabNavigate?.(cell.index, cell.columnIndex, event.shiftKey)) {
        event.preventDefault();
      }
      return;
    }
    if (event.shiftKey) return;
    const bodyElement = event.currentTarget as HTMLElement;
    // 从滚动容器进入时已聚焦首格；只有仍停在首格才把焦点交还表头。
    if (cell.cellElement !== bodyElement.querySelector('td[data-column-id][tabindex]')) return;
    const headerControl = cell.cellElement
      .closest('table')
      ?.tHead?.querySelector<HTMLElement>(
        'button:not(:disabled), [tabindex="0"], input:not(:disabled), a[href]'
      );
    if (!headerControl) return;
    event.preventDefault();
    headerControl.focus();
  };

  /**
   * 框选快捷键：Ctrl/Cmd+A 全选、Escape 清除、方向键移动 / 扩展 / 延伸到边界。
   * 返回 true 表示事件已被接管，调用方不应再走 DOM 方向键寻路。
   */
  const handleCellRangeShortcut = (event: KeyboardEvent): boolean => {
    if (!options.getCellRangeEnabled()) return false;
    const bodyElement = event.currentTarget as HTMLElement | null;

    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      options.onCellRangeSelectAll?.();
      return true;
    }
    if (event.key === 'Escape') {
      options.onCellRangeClear?.();
      return true;
    }

    const direction = getArrowDirection(event.key);
    if (!direction) return false;

    if (event.shiftKey) {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) options.onCellRangeExtendToEdge?.(direction);
      else options.onCellRangeExtend?.(direction);
      syncBodyCellFocus(bodyElement);
      return true;
    }
    if (hasNoCommandModifier(event)) {
      options.onCellRangeMove?.(direction);
      // 焦点同步失败（目标格尚未渲染）时返回 false，交给 DOM 寻路 / 边界导航兜底。
      if (syncBodyCellFocus(bodyElement)) {
        event.preventDefault();
        return true;
      }
    }
    return false;
  };

  /**
   * 纯 DOM 方向键寻路（未启用框选、或框选无法同步焦点时的兜底）。
   * 找不到相邻 DOM 时交给 `onBoundaryNavigate` 让表格层滚动并重新聚焦。
   */
  const handleArrowDomNavigation = (event: KeyboardEvent) => {
    const direction = getArrowDirection(event.key);
    if (!direction) return;

    const current = findOwnedElement<HTMLTableCellElement>(
      event.target,
      'td[tabindex]',
      event.currentTarget
    );
    const currentRow = current?.closest('tr.s-table-row');
    if (!current || !currentRow) return;

    const currentColumnIndex = Number(current.dataset.colIndex);
    const candidate =
      direction === 'left' || direction === 'right'
        ? findHorizontalNeighbor(current, direction, currentColumnIndex)
        : findVerticalNeighbor(
            event.currentTarget as HTMLElement | null,
            current,
            currentRow,
            direction
          );

    const focusTarget = candidate?.matches('[tabindex]') ? (candidate as HTMLElement) : undefined;
    if (!focusTarget) {
      // 虚拟滚动下相邻行/列可能不在 DOM 中，交给表格层滚动并重新聚焦。
      const rowIndex = Number(currentRow.getAttribute('data-row-index'));
      const columnIndex = Number(current.dataset.colIndex);
      if (
        Number.isFinite(rowIndex) &&
        Number.isFinite(columnIndex) &&
        options.onBoundaryNavigate?.(rowIndex, columnIndex, direction)
      ) {
        event.preventDefault();
      }
      return;
    }
    event.preventDefault();
    focusTarget.focus();
  };

  /**
   * 单元格键盘总入口。按「业务回调 → 键盘编辑 → Tab → 框选快捷键 → DOM 寻路」顺序短路，
   * 每一段职责独立成函数，避免在单个处理器里堆叠多层嵌套。
   */
  const handleBodyKeydown = (event: KeyboardEvent) => {
    const cell = getEventCell(event);
    if (!cell) return;
    options.emit('cellKeyDown', cell.row, cell.columnId, cell.index, cell.columnIndex, event);
    if (event.defaultPrevented) return;
    if (!options.getKeyboardNavigation()) return;
    // 单元格内部的按钮、输入框和业务编辑器拥有自己的键盘交互。
    if (event.target !== cell.cellElement || cell.cellElement.isContentEditable) return;

    if (tryStartKeyboardEdit(event, cell)) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Tab') {
      handleTabKey(event, cell);
      return;
    }
    if (handleCellRangeShortcut(event)) return;
    handleArrowDomNavigation(event);
  };

  return {
    handleBodyClick,
    handleBodyContextmenu,
    handleBodyDblclick,
    handleBodyDragover,
    handleBodyFocusin,
    handleBodyKeydown,
    handleBodyMousedown,
    handleBodyMouseout,
    handleBodyMouseover,
  };
};
