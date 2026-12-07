import { computed } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import type { ShallowRef } from 'vue';
import {
  useColumnVirtual,
  useScroll,
  useVirtual,
  type STableCellRangeApi,
  type STableModel,
} from '../hooks';
import type { BodyEditingApi, BodyEditorNavigateDirection, BodyVirtualApi } from '../types';
import type { useDataState } from './useDataState';
import type { STableSetupContext } from './types';

/**
 * 视图运行时：滚动容器、横纵向虚拟化、Body 能力对象、触底检测与固定列阴影。
 *
 * 滚动容器 ref 由组件顶层持有（模板字符串 ref 需要顶层绑定），这里通过 options 注入。
 */
export const useView = <TData extends RowData>(
  context: STableSetupContext<TData>,
  dataState: ReturnType<typeof useDataState<TData>>,
  tableModel: STableModel<TData>,
  cellRange: STableCellRangeApi<TData>,
  options: {
    scrollContainerRef: Readonly<ShallowRef<HTMLElement | null>>;
    scrollBottomSentinelRef: Readonly<ShallowRef<HTMLElement | null>>;
    onNavigateAfterCommit?: (
      rowIndex: number,
      columnId: string,
      direction: BodyEditorNavigateDirection
    ) => void;
  }
) => {
  const { props, emit, virtual, preserveRow, scrollToBottomOffset, hasScrollToBottomListener } =
    context;
  const {
    patchStore,
    editingTarget,
    getDraftValue,
    getValidationError,
    setEditValue,
    commitEdit,
    cancelEdit,
    expandedRowKeys,
  } = dataState;
  const { table, centerRows, fixedColumnStyles, visibleLeafColumns, visibleLeafColumnById } =
    tableModel;
  const { isCellRangeDragging, handleCellMouseEnter } = cellRange;
  const { scrollContainerRef, scrollBottomSentinelRef, onNavigateAfterCommit } = options;

  const hasFixedColumns = computed(() => fixedColumnStyles.value.size > 0);

  // 阴影 overlay 位置和可见性由 useScroll 的固定列阴影段驱动。

  /**
   * Tab 进入滚动区域后把焦点交给首个数据单元格，后续方向键由 Body 统一委托处理。
   *
   * 点击横向滚动条也会让容器获得焦点；这类指针触发的焦点不能劫持到首行，
   * 否则浏览器会把首行滚入视口，导致页面滚动条跳动。
   * `preventScroll` 进一步保证即使发生焦点转移也不会滚动页面。
   */
  const focusFirstBodyCell = () => {
    const container = scrollContainerRef.value;
    if (!container || !container.matches(':focus-visible')) return;
    container
      .querySelector<HTMLElement>('tbody td.s-table-cell[data-column-id][tabindex]')
      ?.focus({ preventScroll: true });
  };

  const { renderedColumns, scrollToColumn } = useColumnVirtual({
    table,
    virtual,
    visibleColumnById: visibleLeafColumnById,
    scrollElementRef: scrollContainerRef,
  });

  const {
    virtualEnabled,
    virtualItems,
    totalSize,
    domTotalHeight,
    fixedRowHeight,
    getRowVisualTop,
    getMeasuredMainHeight,
    measureElement,
    measureExpandedElement,
    scrollToIndex,
    scrollToTop,
    scrollToEnd,
  } = useVirtual<TData>({
    virtual,
    rows: centerRows,
    scrollElementRef: scrollContainerRef,
    expandedRowKeys,
    preserveRow,
    hasAutoHeight: computed(() =>
      table.getVisibleLeafColumns().some((column) => {
        const def = column.columnDef as { autoHeight?: boolean; ellipsis?: unknown };
        return Boolean(def.autoHeight) && !def.ellipsis;
      })
    ),
  });

  // 纵向虚拟化激活时，通过单一 CSS 变量为 thead / tbody / tfoot 下发统一列宽轨道，
  // 彻底脱离 HTML table-layout 重排，同时保证多级分组表头与固定列严格对齐。
  const gridTemplateColumns = computed<string | undefined>(() => {
    if (!virtualEnabled.value) return undefined;
    const rendered = renderedColumns.value;
    if (rendered.length > 0) {
      const byId = visibleLeafColumnById.value;
      const tracks: string[] = [];
      for (let i = 0; i < rendered.length; i++) {
        const entry = rendered[i]!;
        tracks.push(
          entry.type === 'spacer' ? `${entry.width}px` : `${byId.get(entry.id)?.size ?? 150}px`
        );
      }
      return tracks.join(' ');
    }
    const cols = visibleLeafColumns.value;
    if (cols.length === 0) return '1fr';
    const fixedStyles = fixedColumnStyles.value;
    const hasAutoColumn = cols.some((col) => !col.hasExplicitWidth);
    return cols
      .map((col) => {
        if (!col.hasExplicitWidth) return 'minmax(100px, 1fr)';
        if (hasAutoColumn || fixedStyles.has(col.id)) return `${col.size}px`;
        return `minmax(${col.size}px, ${col.size}fr)`;
      })
      .join(' ');
  });

  // Body 的虚拟 / 编辑能力按对象传递，减少顶层模板的 props 轰炸。
  const virtualApi = computed<BodyVirtualApi | undefined>(() =>
    virtualEnabled.value
      ? {
          enabled: true,
          items: virtualItems.value,
          domTotalHeight: domTotalHeight.value,
          totalSize: totalSize.value,
          fixedRowHeight: fixedRowHeight.value,
          getRowVisualTop,
          getMeasuredMainHeight,
          measureElement,
          measureExpandedElement,
        }
      : undefined
  );

  const editingApi = computed<BodyEditingApi<TData>>(() => ({
    target: editingTarget.value,
    commitOnBlur: props.editConfig?.commitOnBlur,
    getDraftValue,
    getValidationError,
    getCellValue: patchStore.getCellValue,
    isCellDirty: patchStore.isCellDirty,
    getRowPatchRevision: patchStore.getRowRevision,
    resolvePatchedRecord: patchStore.resolveRecord,
    onSetValue: setEditValue,
    onCommit: commitEdit,
    onCancel: cancelEdit,
    onNavigateAfterCommit,
  }));

  // 使用事件监听器、触底插槽或显式阈值时才挂载哨兵。
  const scrollToBottomEnabled = computed(
    () => hasScrollToBottomListener.value || scrollToBottomOffset.value !== undefined
  );
  // 统一滚动能力：框选边缘自动滚动、触底检测（IntersectionObserver 哨兵）和固定列阴影。
  const {
    isScrollToBottom,
    hasLeftShadow: hasFixedColumnLeftShadow,
    hasRightShadow: hasFixedColumnRightShadow,
    shadowInsets: fixedColumnShadowInsets,
  } = useScroll({
    scrollElementRef: scrollContainerRef,
    autoScroll: {
      active: isCellRangeDragging,
      onScrollTick: ({ x, y }) => {
        const container = scrollContainerRef.value;
        const ownerDocument = container?.ownerDocument;
        if (!container || !ownerDocument) return;
        // 指针拖出表格视口时把采样点收敛到可滚动表体边界内，保证自动滚动期间选区持续延展。
        let targetX = x;
        let targetY = y;
        const rect = container.getBoundingClientRect();
        if (rect.width > 2 && rect.height > 2) {
          const headerHeight =
            container.querySelector<HTMLElement>(':scope > table > thead')?.getBoundingClientRect()
              .height ?? 0;
          const minY = Math.min(rect.bottom - 1, rect.top + headerHeight + 1);
          targetX = Math.min(rect.right - 1, Math.max(rect.left + 1, x));
          targetY = Math.min(rect.bottom - 1, Math.max(minY, y));
        }
        const el = ownerDocument.elementFromPoint(targetX, targetY);
        const cell = el?.closest<HTMLElement>('td[data-row-id][data-column-id]');
        if (!cell) return;
        const rowId = cell.getAttribute('data-row-id');
        const columnId = cell.getAttribute('data-column-id');
        if (rowId == null || columnId == null) return;
        handleCellMouseEnter(rowId, columnId);
      },
    },
    scrollToBottom: {
      // 哨兵由模板按监听器、阈值或插槽创建；动态插槽变化不依赖 slots 对象的响应性。
      sentinel: scrollBottomSentinelRef,
      offset: scrollToBottomOffset,
      onScrollToBottom: () => emit('scrollToBottom'),
    },
    fixedColumnShadow: {
      // bordered 与非 bordered 统一由滚动状态驱动阴影叠层，无横向滚动时不产生常驻灰影。
      enabled: hasFixedColumns,
    },
  });

  // 阴影跟随固定区宽度定位，同时扣除容器边框与滚动条占用，避免压盖横向滚动条或 1px 错位。
  const fixedColumnShadowStyles = computed(() => {
    const fixedColumnCount = fixedColumnStyles.value.size;
    const startSize = fixedColumnCount > 0 ? table.getStartTotalSize() : 0;
    const endSize = fixedColumnCount > 0 ? table.getEndTotalSize() : 0;
    const insets = fixedColumnShadowInsets.value;
    return {
      hasStart: startSize > 0,
      hasEnd: endSize > 0,
      left: {
        left: `${startSize + insets.left}px`,
        top: `${insets.top}px`,
        bottom: `${insets.bottom}px`,
      },
      right: {
        right: `${endSize + insets.right}px`,
        top: `${insets.top}px`,
        bottom: `${insets.bottom}px`,
      },
    };
  });

  return {
    scrollContainerRef,
    scrollBottomSentinelRef,
    focusFirstBodyCell,
    renderedColumns,
    scrollToColumn,
    virtualEnabled,
    virtualItems,
    domTotalHeight,
    gridTemplateColumns,
    measureElement,
    measureExpandedElement,
    scrollToIndex,
    scrollToTop,
    scrollToEnd,
    virtualApi,
    editingApi,
    scrollToBottomEnabled,
    isScrollToBottom,
    hasFixedColumnLeftShadow,
    hasFixedColumnRightShadow,
    fixedColumnShadowStyles,
  };
};
