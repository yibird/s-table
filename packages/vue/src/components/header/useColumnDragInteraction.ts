import { computed, type Ref } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import type { TableHeaderContext } from '../../context/table';
import type { STableColumn } from '../../types';
import { useFlipDropAnimation } from '../../interaction/useFlipAnimation';
import { isColumnDragExcludedTarget } from '../../utils/dom';
import type { ResolvedDragAnimation } from '../../utils/dragAnimation';
import { useMouseColumnDragBridge } from './useMouseColumnDragBridge';

/** 列拖拽交互所需的表头上下文（proxyRefs 解包后的值）。 */
type HeaderDragContext = Pick<
  TableHeaderContext,
  'canColumnDrag' | 'onColumnDragStart' | 'onColumnDragOver' | 'onColumnDragEnd' | 'onColumnDrop'
> & {
  columnOrder: string[];
  dragColumnFromIndex: number | undefined;
  dragColumnOverIndex: number | undefined;
  animateColumnDrag: ResolvedDragAnimation;
};

/** 列拖拽预览解析所需的呈现上下文。 */
type HeaderDragPresentation<TData extends RowData> = {
  getColumnById: (columnId: string) => STableColumn<TData> | undefined;
  getColumnDragGhost?: (
    column: STableColumn<TData>,
    index: number
  ) => import('vue').VNodeChild | HTMLElement | null | undefined;
};

/**
 * 列拖拽交互：FLIP 动画、原生 HTML5 DnD、鼠标桥接回退与列索引映射。
 *
 * 组件层只负责把返回的处理器绑定到 thead / HeaderCell 事件。
 */
export const useColumnDragInteraction = <TData extends RowData>(options: {
  theadRef: Readonly<Ref<HTMLTableSectionElement | null>>;
  presentation: HeaderDragPresentation<TData>;
  ctx: HeaderDragContext;
}) => {
  const { theadRef, presentation, ctx } = options;

  const { handleDrop: handleColumnDrop } = useFlipDropAnimation({
    containerRef: theadRef,
    selector: 'th[data-column-id]',
    axis: 'x',
    getKey: (el) => el.getAttribute('data-column-id') ?? undefined,
    duration: ctx.animateColumnDrag ? ctx.animateColumnDrag.duration : undefined,
    easing: ctx.animateColumnDrag ? ctx.animateColumnDrag.easing : undefined,
    canAnimate: () =>
      Boolean(ctx.animateColumnDrag) &&
      (ctx.dragColumnFromIndex ?? -1) >= 0 &&
      (ctx.dragColumnOverIndex ?? -1) >= 0 &&
      ctx.dragColumnFromIndex !== ctx.dragColumnOverIndex,
    onDrop: () => ctx.onColumnDrop(),
  });

  // ==================== 列拖拽索引映射 ====================

  /** 用户列 ID → 用户列索引（排除选择 / 展开 / 序号等注入列）。 */
  const userColumnIndexMap = computed(() => {
    const map = new Map<string, number>();
    for (let index = 0; index < ctx.columnOrder.length; index++) {
      const id = ctx.columnOrder[index];
      if (id) map.set(id, index);
    }
    return map;
  });

  const getUserColumnIndex = (columnId: string): number =>
    userColumnIndexMap.value.get(columnId) ?? -1;

  /** HeaderCell 的 columnDragStart → 用户列索引。 */
  const handleCellDragStart = (columnId: string) => {
    const userIndex = getUserColumnIndex(columnId);
    if (userIndex >= 0) ctx.onColumnDragStart(userIndex);
  };

  /** HeaderCell 的 columnDragOver → 用户列索引。 */
  const handleCellDragOver = (columnId: string, event: DragEvent) => {
    const userIndex = getUserColumnIndex(columnId);
    if (userIndex >= 0) ctx.onColumnDragOver(userIndex, event);
  };

  // ==================== 鼠标拖拽桥接 ====================

  const { handleMouseDragCandidate, clearMouseDrag } = useMouseColumnDragBridge({
    isDraggableSource: (columnId) =>
      presentation.getColumnById(columnId)?.draggable === true && getUserColumnIndex(columnId) >= 0,
    isValidTarget: (columnId) => getUserColumnIndex(columnId) >= 0,
    onDragStart: (columnId) => {
      // 原生 dragstart 路径已在 HeaderCell 内校验，这里覆盖鼠标桥接回退路径。
      const column = presentation.getColumnById(columnId);
      const index = getUserColumnIndex(columnId);
      if (!column || index < 0 || !ctx.canColumnDrag(column, index)) return false;
      handleCellDragStart(columnId);
      return true;
    },
    onDragOver: (columnId, event) => handleCellDragOver(columnId, event),
    onDragEnd: () => ctx.onColumnDragEnd(),
    getGhost: (columnId) => {
      const column = presentation.getColumnById(columnId);
      return column
        ? presentation.getColumnDragGhost?.(column, getUserColumnIndex(columnId))
        : undefined;
    },
    onDrop: (target) => target.dispatchEvent(new Event('drop', { cancelable: true })),
  });

  // 原生 dragstart 的 target 可能是 th；在委托层捕获控件起点，避免逐列表头监听。
  let dragOrigin: EventTarget | null = null;
  const rememberDragOrigin = (event: PointerEvent | MouseEvent) => {
    dragOrigin = event.target;
  };
  const clearDragOrigin = () => {
    dragOrigin = null;
  };
  const handleMouseDown = (event: MouseEvent) => {
    rememberDragOrigin(event);
    handleMouseDragCandidate(event);
  };
  const handleNativeDragStart = (event: DragEvent) => {
    clearMouseDrag();
    if (isColumnDragExcludedTarget(dragOrigin) || isColumnDragExcludedTarget(event.target)) {
      event.preventDefault();
    }
    clearDragOrigin();
  };

  return {
    getUserColumnIndex,
    handleCellDragStart,
    handleCellDragOver,
    handleColumnDrop,
    handleMouseDown,
    rememberDragOrigin,
    clearDragOrigin,
    handleNativeDragStart,
  };
};
