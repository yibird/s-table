import type { Ref } from 'vue';

type RowDragGestureOptions = {
  tbodyRef: Readonly<Ref<HTMLTableSectionElement | null>>;
  onRowDragEnd: () => void;
  trigger: () => 'handle' | 'row' | undefined;
  onRowDragStart?: (rowIndex: number, event: DragEvent) => boolean | void;
};

const NON_DRAGGABLE_SELECTOR =
  'button,input,select,textarea,a,[contenteditable],.s-table-drag-handle';

/**
 * 整行拖拽手势：记录指针起点、抑制拖拽附带 click，并在 dragstart 阶段兜底过滤
 * 交互控件起点。拖拽句柄与框选排除规则共用同一组控件选择器。
 */
export const useBodyRowDragGesture = ({
  tbodyRef,
  onRowDragEnd,
  trigger,
  onRowDragStart,
}: RowDragGestureOptions) => {
  let rowDragOrigin: EventTarget | null = null;
  let suppressRowDragClick = false;

  const rememberRowDragOrigin = (event: PointerEvent | MouseEvent) => {
    rowDragOrigin = event.target;
    suppressRowDragClick = false;
  };

  const clearRowDragOrigin = () => {
    rowDragOrigin = null;
  };

  // 原生 dragend 后的附带 click 不改选区；下一次按下或键盘激活不受影响。
  const consumeRowDragClick = (event: MouseEvent) => {
    const suppress = suppressRowDragClick && event.detail > 0;
    suppressRowDragClick = false;
    return suppress;
  };

  const handleBodyDragEnd = () => {
    suppressRowDragClick = true;
    onRowDragEnd();
    clearRowDragOrigin();
  };

  /** 整行拖拽：捕获起点而非 dragstart target，确保不抢控件手势并抑制本次拖拽的附带 click。 */
  const handleRowDragStartEvent = (event: DragEvent) => {
    if (trigger() !== 'row' || event.defaultPrevented) return;
    const origin = rowDragOrigin;
    rowDragOrigin = null;
    const target = event.target as Element | null;
    if (
      (origin instanceof Element && origin.closest(NON_DRAGGABLE_SELECTOR)) ||
      target?.closest(NON_DRAGGABLE_SELECTOR)
    ) {
      event.preventDefault();
      return;
    }
    const rowElement = target?.closest<HTMLElement>('tr.s-table-row');
    if (!rowElement || rowElement.closest('tbody') !== tbodyRef.value) return;
    const rowIndex = Number(rowElement.getAttribute('data-row-index'));
    if (!Number.isInteger(rowIndex)) return;
    if (onRowDragStart?.(rowIndex, event) === false) {
      event.preventDefault();
      return;
    }
    suppressRowDragClick = true;
  };

  return {
    rememberRowDragOrigin,
    clearRowDragOrigin,
    consumeRowDragClick,
    handleBodyDragEnd,
    handleRowDragStartEvent,
  };
};
