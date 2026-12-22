<template>
  <div
    ref="rootRef"
    :class="[
      's-table',
      `s-table-${size}`,
      {
        's-table-bordered': bordered,
        's-table-striped': striped,
        's-table-resizing': tableModel.isColumnResizing.value,
        's-table-column-dragging': columnState.isColumnDragging.value,
        's-table-row-dragging': columnState.isRowDragging.value,
      },
    ]"
    @copy="cellRangeState.handleCellRangeCopy"
    @paste="spreadsheetEditing.handleCellRangePaste"
    @keydown="cellRangeState.handleCellRangeCopyShortcut"
  >
    <div v-if="$slots.title || title !== undefined" class="s-table-title">
      <slot v-if="$slots.title" name="title" :current-page-data="content.currentPageData.value" />
      <RenderVNode v-else :value="content.titleContent.value" />
    </div>
    <Pagination
      v-for="placement in dataState.topPaginationPlacements.value"
      :key="placement"
      v-bind="dataState.paginationState.value"
      :placement="placement"
      @change="dataState.handlePaginationChange"
    />
    <div class="s-table-scroll-shell">
      <div
        ref="scrollContainerRef"
        class="s-table-container"
        :tabindex="props.keyboardNavigation ? 0 : undefined"
        role="region"
        :aria-label="resolvedLocale.accessibility.table"
        @focus.self="view.focusFirstBodyCell"
      >
        <table
          :class="{ 's-table-virtual-y': view.virtualEnabled.value }"
          :role="view.virtualEnabled.value ? 'table' : undefined"
          :style="tableRootStyle"
        >
          <colgroup v-if="!view.virtualEnabled.value">
            <template v-if="view.renderedColumns.value.length > 0">
              <col
                v-for="entry in view.renderedColumns.value"
                :key="entry.id"
                :span="entry.type === 'spacer' ? entry.colSpan : undefined"
                :style="
                  entry.type === 'spacer'
                    ? { width: `${entry.colSpan > 0 ? entry.width / entry.colSpan : 0}px` }
                    : getVisibleColumnStyle(entry.id)
                "
              />
            </template>
            <template v-else>
              <col
                v-for="column in tableModel.visibleLeafColumns.value"
                :key="column.id"
                :style="column.hasExplicitWidth ? { width: `${column.size}px` } : undefined"
              />
            </template>
          </colgroup>
          <Header
            v-if="showHeader"
            :class="{ 's-table-header-fixed': fixedHeader }"
            :header-groups="tableModel.headerGroups.value"
            :rendered-columns="view.renderedColumns.value"
            :virtual-y="view.virtualEnabled.value"
          >
            <template v-if="$slots.filterPanel" #filterPanel="scope">
              <slot name="filterPanel" v-bind="scope" />
            </template>
          </Header>
          <Body
            class="s-table-body"
            :rows="tableModel.rows.value"
            :top-rows="tableModel.topRows.value"
            :center-rows="tableModel.centerRows.value"
            :bottom-rows="tableModel.bottomRows.value"
            :col-span="tableModel.visibleLeafColumns.value.length || 1"
            :virtual-api="view.virtualApi.value"
            :editing-api="view.editingApi.value"
            :visible-column-ids="tableModel.visibleColumnIds.value"
            :rendered-columns="view.renderedColumns.value"
          >
            <template #empty>
              <slot name="empty" />
            </template>
            <template v-if="$slots.expandedRowRender" #expandedRowRender="scope">
              <slot
                name="expandedRowRender"
                :record="scope.record"
                :index="scope.index"
                :expanded="scope.expanded"
              />
            </template>
            <template v-if="$slots.cellEditor" #cellEditor="scope">
              <slot name="cellEditor" v-bind="scope" />
            </template>
            <template v-if="$slots.groupRow" #groupRow="scope">
              <slot name="groupRow" v-bind="scope" />
            </template>
          </Body>
          <ColumnFooter
            v-if="content.hasColumnFooter.value"
            :footer-groups="content.columnFooterGroups.value"
            :sticky="summaryFixed"
          />
          <Summary
            v-if="$slots.summary"
            :visible-leaf-columns="tableModel.visibleLeafColumns.value"
            :sticky="summaryFixed"
          >
            <slot name="summary" />
          </Summary>
        </table>
        <div
          v-if="$slots.scrollToBottom || view.scrollToBottomEnabled.value"
          ref="scrollBottomSentinelRef"
          class="s-table-scroll-bottom-sentinel"
          aria-hidden="true"
        />
        <div
          v-if="view.isScrollToBottom.value && $slots.scrollToBottom"
          class="s-table-scroll-to-bottom"
        >
          <slot name="scrollToBottom" />
        </div>
      </div>
      <div
        v-if="view.fixedColumnShadowStyles.value.hasStart && view.hasFixedColumnLeftShadow.value"
        class="s-table-fixed-column-shadow s-table-fixed-column-shadow-left"
        :style="view.fixedColumnShadowStyles.value.left"
        aria-hidden="true"
      />
      <div
        v-if="view.fixedColumnShadowStyles.value.hasEnd && view.hasFixedColumnRightShadow.value"
        class="s-table-fixed-column-shadow s-table-fixed-column-shadow-right"
        :style="view.fixedColumnShadowStyles.value.right"
        aria-hidden="true"
      />
    </div>
    <Footer
      v-if="$slots.footer || footer !== undefined"
      :styles="styles?.footer"
      :classes="classes?.footer"
    >
      <slot v-if="$slots.footer" name="footer" v-bind="content.footerScope.value" />
      <RenderVNode
        v-else-if="content.footerContent.value !== undefined"
        :value="content.footerContent.value"
      />
    </Footer>
    <Pagination
      v-for="placement in dataState.bottomPaginationPlacements.value"
      :key="placement"
      v-bind="dataState.paginationState.value"
      :placement="placement"
      @change="dataState.handlePaginationChange"
    />
    <Loading v-if="loading">
      <slot name="loading" />
    </Loading>
    <ContextMenu
      v-if="$slots.contextMenu"
      :is-open="events.contextMenuOpen.value && Boolean(events.contextRow.value)"
      :pos-x="events.contextMenuPosX.value"
      :pos-y="events.contextMenuPosY.value"
      :close="events.closeContextMenu"
      :aria-label="resolvedLocale.accessibility.contextMenu"
      :theme-style="events.themeStyle.value"
      :trigger-node="rootRef"
      :get-popup-container="resolvePopupContainer"
    >
      <slot
        v-if="events.contextRow.value"
        name="contextMenu"
        :row="events.contextRow.value"
        :row-index="events.contextRowIndex.value"
        :close="events.closeContextMenu"
      />
    </ContextMenu>
    <CellRangePopover
      v-if="$slots.cellRangePopover"
      :is-open="events.cellRangePopoverOpen.value"
      :range-key="events.cellRangePopoverKey.value"
      :anchor-container="scrollContainerRef"
      :placement="cellRangeSelection?.popover?.placement"
      :offset="cellRangeSelection?.popover?.offset"
      :aria-label="resolvedLocale.accessibility.cellRangePopover"
      :theme-style="events.themeStyle.value"
      :trigger-node="rootRef"
      :get-popup-container="resolvePopupContainer"
    >
      <slot
        v-if="events.cellRangePopoverContext.value"
        name="cellRangePopover"
        v-bind="events.cellRangePopoverContext.value"
      />
    </CellRangePopover>
  </div>
</template>
<script setup lang="ts" generic="TData extends RowData = RowData">
import {
  computed,
  getCurrentInstance,
  isReactive,
  onBeforeUpdate,
  provide,
  shallowRef,
  toRef,
  toRefs,
  useSlots,
  useTemplateRef,
  watch,
} from 'vue';
import type { RowData, Table, TableFeatures } from '@tanstack/vue-table';
import { RenderVNode } from './ui/render-vnode';
import {
  Header,
  Body,
  Footer,
  Summary,
  ColumnFooter,
  Pagination,
  Loading,
  ContextMenu,
  CellRangePopover,
} from './components';
import { useCellRange, useSTable, type STableModel } from './hooks';
import { useTableContent } from './setup/useTableContent';
import { useSpreadsheetEditing } from './setup/useSpreadsheetEditing';
import {
  useApi,
  useColumnState,
  useDataState,
  useEvents,
  useTableProvide,
  useView,
  type STableSetupContext,
} from './setup';
import { decodeRowKey, normalizeCellRangeSelection } from './utils';
import { SELECTION_COLUMN_ID } from './constants';
import { resolveDragAnimation } from './utils/dragAnimation';
import type { STableEmits, STableProps, STableRowKey, STableSlots } from './types';
import { LocaleContextKey, defaultLocale, mergeLocale } from './locales';

const props = withDefaults(defineProps<STableProps<TData>>(), {
  dataSource: () => [],
  columns: () => [],
  size: 'middle',
  bordered: false,
  striped: false,
  loading: false,
  virtual: false,
  showHeader: true,
  fixedHeader: true,
  title: undefined,
  footer: undefined,
  columnResizeMode: 'onEnd',
  paginationPlacement: 'bottomEnd',
  keyboardNavigation: true,
  summaryFixed: false,
  locale: () => defaultLocale,
});
defineSlots<STableSlots<TData>>();
const emit = defineEmits<STableEmits<TData>>();
const slots = useSlots();

const currentInstance = getCurrentInstance();
const readScrollToBottomListener = () => {
  const vnodeProps = currentInstance?.vnode.props as Record<string, unknown> | null | undefined;
  return Boolean(vnodeProps?.onScrollToBottom || vnodeProps?.onScrollToBottomOnce);
};
const hasScrollToBottomListener = shallowRef(readScrollToBottomListener());
onBeforeUpdate(() => {
  hasScrollToBottomListener.value = readScrollToBottomListener();
});

const resolvedLocale = computed(() => mergeLocale(props.locale));
const rootRef = useTemplateRef<HTMLElement>('rootRef');
const scrollContainerRef = useTemplateRef<HTMLElement>('scrollContainerRef');
const scrollBottomSentinelRef = useTemplateRef<HTMLElement>('scrollBottomSentinelRef');

const resolvePopupContainer = (trigger: HTMLElement): HTMLElement => {
  const container = props.getPopupContainer?.(trigger);
  return container?.isConnected ? container : trigger.ownerDocument.body;
};

const propRefs = toRefs(props);
const { tree, columnDrag, size, styles, classes } = propRefs;

const dataSourceRevision = shallowRef(0);
const columnRevision = shallowRef(0);
const ignoreCellKey = toRef(() => props.performance?.ignoreCellKey);
const preserveRow = toRef(() => props.performance?.preserveRow);
watch(
  () => (props.performance?.deepWatchDataSource ? props.dataSource : undefined),
  () => {
    dataSourceRevision.value++;
  },
  { deep: true }
);
watch(
  () => (props.performance?.deepWatchColumns ? props.columns : undefined),
  () => {
    columnRevision.value++;
  },
  { deep: true }
);

const treeIndentSize = computed(() => {
  if (!tree.value) return undefined;
  const indent = tree.value.indentSize;
  return typeof indent === 'number' && Number.isFinite(indent) && indent >= 0 ? indent : 16;
});
const expandable = computed(() => props.expandable);
const rowDragEnabled = toRef(() => Boolean(props.rowDrag));
const rowDragConfig = toRef(() => {
  const value = props.rowDrag;
  if (typeof value === 'function') return { canDrag: value };
  return typeof value === 'object' ? value : undefined;
});
const animateRowDrag = toRef(() => resolveDragAnimation(rowDragConfig.value?.animation));
const animateColumnDrag = toRef(() => resolveDragAnimation(columnDrag.value?.animation));

const dataSource = computed(() => {
  dataSourceRevision.value.toString();
  const source = props.dataSource;
  if (!Array.isArray(source)) {
    if (source != null && import.meta.env?.DEV) {
      console.warn('[STable] `dataSource` 必须是数组，已回退为空数组。');
    }
    return [];
  }
  return isReactive(source) ? [...source] : source;
});

const tableInstance = shallowRef<Table<TableFeatures, TData>>();
const getTable = () => tableInstance.value;

let warnedRowDragRangeConflict = false;
const cellRangeSelection = computed(() => {
  const normalized = normalizeCellRangeSelection(props.cellRangeSelection);
  if (!normalized) return undefined;
  if (rowDragEnabled.value && rowDragConfig.value?.trigger === 'row') {
    if (import.meta.env?.DEV && !warnedRowDragRangeConflict) {
      warnedRowDragRangeConflict = true;
      console.warn(
        '[STable] `rowDrag.trigger = "row"` 与 `cellRangeSelection` 互斥：整行拖拽已启用，单元格框选已自动禁用。'
      );
    }
    return undefined;
  }
  return normalized;
});

const context: STableSetupContext<TData> = {
  ...propRefs,
  cellRangeSelection,
  hasScrollToBottomListener,
  preserveRow,
  props,
  emit,
  slots,
  resolvedLocale,
  dataSource,
  treeIndentSize,
  expandable,
  rowDragEnabled,
  rowDragConfig,
  animateColumnDrag,
  tableInstance,
  getTable,
  rootRef,
  classes,
};

// ── 领域状态与 TanStack 引擎编排 ──
const dataState = useDataState<TData>(context);
let tableModel!: STableModel<TData>;
const columnState = useColumnState<TData>(context, dataState, {
  getRows: () => tableModel.rows.value,
  columnRevision,
});
tableModel = useSTable<TData>({
  props,
  tableInstance,
  dataSource,
  cellRangeSelection,
  expandable,
  columns: columnState,
  data: dataState,
  onColumnResizeStart: (payload) => emit('columnResizeStart', payload),
  onColumnResizeEnd: (payload) => emit('columnResizeEnd', payload),
});
const cellRangeState = useCellRange<TData>({
  table: tableModel.table,
  enabled: toRef(() => cellRangeSelection.value !== undefined),
  rows: tableModel.rows,
  cellSelectionState: tableModel.cellSelectionState,
  visibleColumnIds: tableModel.visibleColumnIds,
  cellRangeSelection,
  dataSource,
  rowKey: context.rowKey,
  tree,
  rootRef,
  getColumnById: columnState.getColumnById,
  patchStore: dataState.patchStore,
  getOnCellRangeCopy: () => props.onCellRangeCopy,
  onSelectionChange: (range) => emit('cellRangeChange', range),
  onSelectionEnd: (range, records) => {
    // 对齐 Surely Vue：默认与行选择 Checkbox 完全独立；需联动时显式配置 'selectionColumn' 或 true。
    const toggleMode = cellRangeSelection.value?.toggleRowSelection ?? false;
    if (toggleMode !== false && props.rowSelection && props.rowSelection.type !== 'radio') {
      const minCol = Math.min(range.startCol, range.endCol);
      const maxCol = Math.max(range.startCol, range.endCol);
      const minRow = Math.min(range.startRow, range.endRow);
      const maxRow = Math.max(range.startRow, range.endRow);
      const coversSelectionColumn = tableModel.visibleColumnIds.value
        .slice(minCol, maxCol + 1)
        .includes(SELECTION_COLUMN_ID);
      const isMultiCellRange = minRow !== maxRow || minCol !== maxCol;
      if (coversSelectionColumn || (toggleMode === true && isMultiCellRange)) {
        const rowKeysToToggle: STableRowKey[] = [];
        const renderedRows = tableModel.rows.value;
        for (let i = minRow; i <= maxRow; i++) {
          const row = renderedRows[i];
          if (row && !row.getIsGrouped()) rowKeysToToggle.push(decodeRowKey(row.id));
        }
        if (rowKeysToToggle.length > 0) dataState.toggleRows(rowKeysToToggle);
      }
    }
    emit('cellRangeSelect', range, records);
  },
  onRangeClear: () => emit('cellRangeChange', null),
});

let spreadsheetEditing!: ReturnType<typeof useSpreadsheetEditing<TData>>;
const view = useView<TData>(context, dataState, tableModel, cellRangeState, {
  scrollContainerRef,
  scrollBottomSentinelRef,
  onNavigateAfterCommit: (rowIndex, columnId, direction) =>
    spreadsheetEditing.handleNavigateAfterCommit(rowIndex, columnId, direction),
});
spreadsheetEditing = useSpreadsheetEditing<TData>({
  context,
  dataState,
  tableModel,
  cellRange: cellRangeState,
  view,
  scrollContainerRef,
});

const content = useTableContent({ context, dataState, tableModel });
const events = useEvents<TData>(context, dataState, cellRangeState);
defineExpose(
  useApi<TData>({
    context,
    dataState,
    columnState,
    tableModel,
    cellRange: cellRangeState,
    view,
    pasteCellRange: spreadsheetEditing.pasteCellRange,
  })
);

const tableRootStyle = computed(() =>
  view.gridTemplateColumns.value
    ? { ...tableModel.tableStyle.value, '--s-table-grid-cols': view.gridTemplateColumns.value }
    : tableModel.tableStyle.value
);

const getVisibleColumnStyle = (columnId: string) => {
  const column = tableModel.visibleLeafColumnById.value.get(columnId);
  return column?.hasExplicitWidth ? { width: `${column.size}px` } : undefined;
};

// ── 统一上下文注入 ──
useTableProvide<TData>({
  context,
  emit,
  dataState,
  columnState,
  tableModel,
  cellRangeState,
  spreadsheetEditing,
  animateRowDrag,
  ignoreCellKey,
  onBodyEvent: events.onBodyEvent,
  resolvePopupContainer,
});
provide(LocaleContextKey, { locale: resolvedLocale });
</script>
