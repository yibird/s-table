import { nextTick, onBeforeUnmount, shallowRef, type ShallowRef } from 'vue';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import { getOwnerDocument, getOwnerWindow } from '../../utils/dom';
import { getRowVisibleIndex } from '../../adapter/tableDisplayOrder';

export const useContextMenu = <TData extends RowData>() => {
  const isOpen = shallowRef(false);
  const posX = shallowRef(0);
  const posY = shallowRef(0);
  const contextRow = shallowRef<TData | null>(null) as ShallowRef<TData | null>;
  const contextRowIndex = shallowRef(-1);
  let listenerDocument: Document | undefined;
  let listenerWindow: Window | undefined;
  let registerRafId: number | null = null;
  /** Esc 关闭时用于归还焦点的触发单元格。 */
  let restoreTarget: HTMLElement | null = null;
  /**
   * 打开菜单瞬间各滚动容器的位置快照。
   *
   * 浏览器把 scroll 事件节流到帧，滚动结束后仍可能有「迟到」的事件。右键前如果刚滚动过
   * （Playwright 的 scrollIntoView、`scrollTo`、惯性滚动收尾等），这些事件会在菜单打开后
   * 才派发，若无条件关闭菜单，就会出现「右键菜单闪一下就消失」。只在实际位移发生变化时
   * 关闭，既能忽略迟到事件，又能保证用户真正滚动时菜单跟随收起。
   */
  let scrollSnapshot: Array<{ element: HTMLElement; top: number; left: number }> = [];

  const captureScrollSnapshot = (ownerDocument: Document | undefined) => {
    scrollSnapshot = [];
    if (!ownerDocument) return;
    const seen = new Set<Element>();
    const add = (element: Element | null) => {
      if (!element || seen.has(element)) return;
      const candidate = element as HTMLElement;
      if (typeof candidate.scrollTop !== 'number') return;
      seen.add(element);
      scrollSnapshot.push({
        element: candidate,
        top: candidate.scrollTop,
        left: candidate.scrollLeft,
      });
    };
    add(ownerDocument.scrollingElement);
    add(ownerDocument.documentElement);
    // 表格滚动容器等可滚动祖先都在 restoreTarget 的祖先链上。
    let node: HTMLElement | null = restoreTarget;
    while (node) {
      add(node);
      node = node.parentElement;
    }
  };

  const removeGlobalListeners = () => {
    if (registerRafId !== null) {
      listenerWindow?.cancelAnimationFrame(registerRafId);
      registerRafId = null;
    }
    listenerDocument?.removeEventListener('mousedown', handleClickOutside, true);
    listenerDocument?.removeEventListener('keydown', handleKeyDown, true);
    listenerDocument?.removeEventListener('scroll', handleScroll, true);
    listenerDocument = undefined;
    listenerWindow = undefined;
  };

  const registerGlobalListeners = (ownerDocument: Document | undefined) => {
    removeGlobalListeners();
    const ownerWindow = getOwnerWindow(ownerDocument?.documentElement);
    if (!ownerDocument || !ownerWindow) return;
    listenerDocument = ownerDocument;
    listenerWindow = ownerWindow;
    // 延迟一帧注册，避免触发当前 contextmenu 事件链。
    registerRafId = ownerWindow.requestAnimationFrame(() => {
      registerRafId = null;
      if (!isOpen.value || listenerDocument !== ownerDocument) return;
      ownerDocument.addEventListener('mousedown', handleClickOutside, true);
      ownerDocument.addEventListener('keydown', handleKeyDown, true);
      ownerDocument.addEventListener('scroll', handleScroll, true);
    });
  };

  const handleContextMenu = (
    row: Row<TableFeatures, TData>,
    event: MouseEvent,
    rowIndex = getRowVisibleIndex(row)
  ) => {
    event.preventDefault();
    const origin = event.target as Element | null;
    restoreTarget =
      origin?.closest<HTMLElement>('td[data-column-id]') ??
      origin?.closest<HTMLElement>('.s-table-row') ??
      null;
    contextRow.value = row.original;
    contextRowIndex.value = rowIndex;
    posX.value = event.clientX;
    posY.value = event.clientY;
    captureScrollSnapshot(getOwnerDocument(event.currentTarget as Node | null));
    isOpen.value = true;
    registerGlobalListeners(getOwnerDocument(event.currentTarget as Node | null));
  };

  const closeMenu = (restoreFocus = false) => {
    const target = restoreTarget;
    restoreTarget = null;
    scrollSnapshot = [];
    isOpen.value = false;
    contextRow.value = null;
    contextRowIndex.value = -1;
    removeGlobalListeners();
    if (restoreFocus && target?.isConnected) {
      nextTick(() => target.focus());
    }
  };

  const handleClickOutside = (event: MouseEvent) => {
    const target = event.target;
    // 监听器注册在 document capture 阶段，必须在此识别 Teleport 菜单本体；
    // 仅在菜单节点上 stopPropagation 已来不及阻止 capture 监听。
    if ((target as Element | null)?.closest?.('.s-table-context-menu')) return;
    if (isOpen.value) closeMenu();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen.value) closeMenu(true);
  };

  const handleScroll = (event: Event) => {
    if (!isOpen.value) return;
    const target = event.target as Node | null;
    const element =
      target && target.nodeType === 1
        ? (target as HTMLElement)
        : ((listenerDocument?.scrollingElement ??
            listenerDocument?.documentElement) as HTMLElement | null);
    if (!element) {
      closeMenu();
      return;
    }
    const snapshot = scrollSnapshot.find((item) => item.element === element);
    // 位置与快照一致：这是菜单打开前那次滚动迟到的 scroll 事件，保持菜单打开。
    if (snapshot && snapshot.top === element.scrollTop && snapshot.left === element.scrollLeft) {
      return;
    }
    closeMenu();
  };

  onBeforeUnmount(removeGlobalListeners);

  return {
    isOpen,
    posX,
    posY,
    contextRow,
    contextRowIndex,
    handleContextMenu,
    closeMenu,
  };
};
