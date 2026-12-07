import { computed, shallowRef, watch } from 'vue';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type {
  BodyEventDispatcher,
  BodyEventMap,
  STableCellRangePopoverSlotContext,
} from '../types';
import { decodeRowKey, toSTableCellEvent, toSTableRowEvent } from '../utils';
import { useContextMenu, useThemeVariables, type STableCellRangeApi } from '../hooks';
import type { useDataState } from './useDataState';
import type { STableSetupContext } from './types';

/**
 * 事件桥接：把 Body 事件委托统一转换为公开事件，并接管行右键菜单、框选弹出层与主题变量。
 */
export const useEvents = <TData extends RowData>(
  context: STableSetupContext<TData>,
  dataState: ReturnType<typeof useDataState<TData>>,
  cellRangeState: STableCellRangeApi<TData>
) => {
  const { props, slots, emit, rootRef, cellRangeSelection } = context;
  const { toggleExpand, handleEditTrigger } = dataState;

  const {
    isOpen: contextMenuOpen,
    posX: contextMenuPosX,
    posY: contextMenuPosY,
    contextRow,
    contextRowIndex,
    handleContextMenu,
    closeMenu: closeContextMenu,
  } = useContextMenu<TData>();

  // ==================== 框选弹出层（#cellRangePopover） ====================
  const popoverDismissed = shallowRef(false);
  const closeCellRangePopover = () => {
    popoverDismissed.value = true;
  };

  // 选区变化或一次拖拽重新落定时恢复弹出层展示，使 close() 只作用于当次选区。
  watch([cellRangeState.cellRange, cellRangeState.isCellRangeDragging], ([, dragging]) => {
    if (!dragging) popoverDismissed.value = false;
  });

  const cellRangePopoverContext = computed<STableCellRangePopoverSlotContext<TData> | null>(() => {
    const config = cellRangeSelection.value;
    if (
      !config ||
      !slots.cellRangePopover ||
      popoverDismissed.value ||
      cellRangeState.isCellRangeDragging.value ||
      contextMenuOpen.value
    ) {
      return null;
    }
    const payload = cellRangeState.getCellRangePopoverPayload(closeCellRangePopover);
    if (!payload) return null;
    const minCells = Math.max(1, config.popover?.minCells ?? 2);
    return payload.cells.length >= minCells ? payload : null;
  });

  const cellRangePopoverOpen = computed(() => cellRangePopoverContext.value !== null);
  const cellRangePopoverKey = computed(() => {
    const ctx = cellRangePopoverContext.value;
    if (!ctx) return '';
    return `${ctx.startRow}:${ctx.endRow}:${ctx.startCol}:${ctx.endCol}:${ctx.ranges.length}`;
  });

  const anyOverlayOpen = computed(() => contextMenuOpen.value || cellRangePopoverOpen.value);
  const { themedStyle: themeStyle } = useThemeVariables(rootRef, anyOverlayOpen);

  const handlers: { [K in keyof BodyEventMap<TData>]: (...args: BodyEventMap<TData>[K]) => void } =
    {
      rowContextMenu: (row, index, event) => {
        emit('rowContextMenu', toSTableRowEvent(row, index, event));
        if (slots.contextMenu) handleContextMenu(row, event, index);
      },
      rowClick: (row: Row<TableFeatures, TData>, index: number, event: MouseEvent) => {
        emit('rowClick', toSTableRowEvent(row, index, event));
        if (props.expandRowByClick && row.getCanExpand()) toggleExpand(decodeRowKey(row.id));
      },
      rowDoubleClick: (row, index, event) =>
        emit('rowDoubleClick', toSTableRowEvent(row, index, event)),
      rowMouseEnter: (row, index, event) =>
        emit('rowMouseEnter', toSTableRowEvent(row, index, event)),
      rowMouseLeave: (row, index, event) =>
        emit('rowMouseLeave', toSTableRowEvent(row, index, event)),
      cellClick: (row, columnId, index, columnIndex, event) => {
        const payload = toSTableCellEvent(row, columnId, index, columnIndex, event);
        emit('cellClick', payload);
        handleEditTrigger(payload, 'click');
      },
      cellDoubleClick: (row, columnId, index, columnIndex, event) => {
        const payload = toSTableCellEvent(row, columnId, index, columnIndex, event);
        emit('cellDoubleClick', payload);
        handleEditTrigger(payload, 'dblclick');
      },
      cellContextMenu: (row, columnId, index, columnIndex, event) =>
        emit('cellContextMenu', toSTableCellEvent(row, columnId, index, columnIndex, event)),
      cellMouseEnter: (row, columnId, index, columnIndex, event) =>
        emit('cellMouseEnter', toSTableCellEvent(row, columnId, index, columnIndex, event)),
      cellMouseLeave: (row, columnId, index, columnIndex, event) =>
        emit('cellMouseLeave', toSTableCellEvent(row, columnId, index, columnIndex, event)),
      cellKeyDown: (row, columnId, index, columnIndex, event) =>
        emit('cellKeyDown', toSTableCellEvent(row, columnId, index, columnIndex, event)),
    };

  const onBodyEvent: BodyEventDispatcher<TData> = (event, ...args) => {
    (handlers[event] as (...params: unknown[]) => void)(...args);
  };

  return {
    contextMenuOpen,
    cellRangePopoverOpen,
    cellRangePopoverContext,
    cellRangePopoverKey,
    contextMenuPosX,
    contextMenuPosY,
    contextRow,
    contextRowIndex,
    closeContextMenu,
    closeCellRangePopover,
    themeStyle,
    onBodyEvent,
  };
};
