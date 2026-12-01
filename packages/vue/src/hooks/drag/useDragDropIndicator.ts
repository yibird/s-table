import { onBeforeUnmount } from 'vue';
import type { STableDropPosition } from '../../types';

type UseDragDropIndicatorOptions = {
  /** 指示器节点 class。 */
  className: string;
  /** 滚动容器选择器（指示器挂载点）。 */
  containerSelector: string;
};

/**
 * 拖拽落点指示线：独立浮层绘制 + rAF 合并写入 + 布局缓存。
 *
 * - 只在行 / 落点变化时读取 `getBoundingClientRect`，滚动与窗口尺寸变化使缓存失效；
 * - 样式写入合并到每帧一次，并跳过未变化的数值，避免 dragover 高频写样式；
 * - 节点由 hook 自行创建、挂载和清理，不修改单元格布局。
 */
export const useDragDropIndicator = ({
  className,
  containerSelector,
}: UseDragDropIndicatorOptions) => {
  let node: HTMLElement | null = null;
  let container: HTMLElement | null = null;
  let table: HTMLTableElement | null = null;
  let containerLeft = 0;
  let containerTop = 0;
  let tableLeft = 0;
  let tableWidth = 0;
  let layoutDirty = true;
  let frame = -1;
  let pending: { rowElement: HTMLElement; rect: DOMRect; position: STableDropPosition } | null =
    null;
  let lastX = Number.NaN;
  let lastY = Number.NaN;
  let lastWidth = Number.NaN;
  let lastHidden: boolean | undefined;

  const ownerWindow = () => container?.ownerDocument.defaultView ?? null;

  const detachLayoutListeners = () => {
    const win = ownerWindow();
    win?.removeEventListener('scroll', invalidateLayout, true);
    win?.removeEventListener('resize', invalidateLayout);
  };

  function invalidateLayout() {
    layoutDirty = true;
  }

  const attachLayoutListeners = () => {
    const win = ownerWindow();
    win?.addEventListener('scroll', invalidateLayout, true);
    win?.addEventListener('resize', invalidateLayout);
  };

  const ensureLayout = () => {
    if (!container || !table || !layoutDirty) return;
    const containerRect = container.getBoundingClientRect();
    const tableRect = table.getBoundingClientRect();
    containerLeft = containerRect.left;
    containerTop = containerRect.top;
    tableLeft = tableRect.left;
    tableWidth = tableRect.width;
    layoutDirty = false;
  };

  const paint = () => {
    frame = -1;
    if (!pending) return;
    const { rowElement, rect, position } = pending;
    const nextContainer = rowElement.closest<HTMLElement>(containerSelector);
    const nextTable = rowElement.closest<HTMLTableElement>('table');
    if (!nextContainer || !nextTable) {
      clear();
      return;
    }
    if (nextContainer !== container || nextTable !== table) {
      detachLayoutListeners();
      container = nextContainer;
      table = nextTable;
      layoutDirty = true;
      attachLayoutListeners();
    }

    const created = !node;
    if (!node) {
      node = container.ownerDocument.createElement('div');
      node.className = className;
      node.setAttribute('aria-hidden', 'true');
      // 首次定位不能从 (0,0) 过渡到目标行，否则会出现从左上角滑入的错觉。
      node.style.transition = 'none';
    }
    if (node.parentElement !== container) container.appendChild(node);

    ensureLayout();
    const boundary =
      rect.top -
      containerTop +
      container.scrollTop +
      (rect.height || 0) * (position === 'after' ? 1 : 0);
    const x = Math.round(tableLeft - containerLeft + container.scrollLeft);
    const y = Math.round(boundary - 1.5);
    const width = Math.round(tableWidth);
    const hidden = position === 'inside';

    if (x !== lastX || y !== lastY || width !== lastWidth || hidden !== lastHidden) {
      lastX = x;
      lastY = y;
      lastWidth = width;
      lastHidden = hidden;
      node.style.width = `${width}px`;
      node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      node.style.display = hidden ? 'none' : '';
    }
    if (created) {
      const createdNode = node;
      container.ownerDocument.defaultView?.requestAnimationFrame(() => {
        if (createdNode === node) createdNode.style.transition = '';
      });
    }
  };

  /** 更新指示线位置；同一帧内多次调用只写入最后一帧。 */
  const show = (rowElement: HTMLElement, rect: DOMRect, position: STableDropPosition) => {
    pending = { rowElement, rect, position };
    if (frame === -1) frame = requestAnimationFrame(paint);
  };

  function clear() {
    pending = null;
    if (frame !== -1) {
      cancelAnimationFrame(frame);
      frame = -1;
    }
    if (node) {
      node.remove();
      node = null;
    }
    detachLayoutListeners();
    container = null;
    table = null;
    layoutDirty = true;
    lastX = Number.NaN;
    lastY = Number.NaN;
    lastWidth = Number.NaN;
    lastHidden = undefined;
  }

  onBeforeUnmount(clear);

  return { show, clear };
};
