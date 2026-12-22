<template>
  <tbody
    ref="tbodyRef"
    :role="virtualApi?.enabled ? 'rowgroup' : undefined"
    :class="[
      's-table-body',
      { 's-table-cell-range-dragging': ctx.isCellRangeDragging },
      tableCtx.classes?.body,
    ]"
    :style="tableCtx.styles?.body"
    @click="handleBodyClick"
    @contextmenu="handleBodyContextmenu"
    @dragover="handleBodyDragover"
    @drop.prevent="handleRowDrop"
    @dragend.capture="handleBodyDragEnd"
    @pointerdown.capture="rememberRowDragOrigin"
    @mousedown.capture="handleBodyMousedownCapture"
    @pointerup.capture="clearRowDragOrigin"
    @mouseup.capture="clearRowDragOrigin"
    @pointercancel.capture="clearRowDragOrigin"
    @mouseover="handleBodyMouseover"
    @mouseout="handleBodyMouseout"
    @mouseover.capture="handleTooltipOver"
    @mouseout.capture="handleTooltipOut"
    @focusin.capture="handleBodyFocusIn"
    @focusout.capture="handleTooltipOut"
    @dblclick="handleBodyDblclick"
    @keydown="handleBodyKeydown"
  >
    <tr v-if="showEmptyRow" class="s-table-empty-row">
      <td :colspan="colSpan" class="s-table-cell s-table-empty-cell">
        <Empty>
          <slot name="empty" />
        </Empty>
      </td>
    </tr>
    <tr
      v-if="virtualApi?.enabled && rows.length > 0 && hasVisibleColumns"
      class="s-table-virtual-track"
      aria-hidden="true"
      :style="{ height: virtualApi.domTotalHeight + 'px' }"
    />
    <template v-if="hasVisibleColumns">
      <template v-for="item in renderItems" :key="item.slotKey">
        <tr
          :ref="item.ref"
          :role="virtualApi?.enabled ? 'row' : undefined"
          :draggable="
            ctx.rowDragTrigger === 'row' && ctx.canRowDrag(item.index) !== false
              ? 'true'
              : undefined
          "
          @dragstart="handleRowDragStartEvent"
          :data-index="item.dataIndex"
          :data-row-index="item.index"
          :data-row-id="item.row.id"
          :data-row-key="item.publicRowKey"
          v-bind="item.rowAttrs?.attrs"
          :class="[item.rowClasses, item.rowAttrs?.class]"
          :style="[item.rowAttrs?.style, item.rowStyle, item.pinnedStyle, item.virtualStyle]"
        >
          <td
            v-if="item.flags & ROW_FLAG_GROUPED && $slots.groupRow"
            :colspan="colSpan"
            :role="virtualApi?.enabled ? 'cell' : undefined"
            class="s-table-cell s-table-group-row-cell"
          >
            <slot name="groupRow" v-bind="getGroupRowContext(item.row)" />
          </td>
          <template v-else>
            <template v-for="entry in getRenderedCells(item.row)" :key="entry.id">
              <td
                v-if="isColumnSpacer(entry)"
                class="s-table-cell s-table-column-virtual-spacer"
                :colspan="entry.colSpan"
                :style="{ width: `${entry.width}px`, padding: 0, border: 0 }"
                aria-hidden="true"
              />
              <td
                v-else-if="!hasSpanning || !entry.getIsCovered()"
                :role="virtualApi?.enabled ? 'cell' : undefined"
                :class="[
                  's-table-cell',
                  getFixedClassName(entry.column.id),
                  cellRangeEnabled && !entry.getIsGrouped()
                    ? getRangeClasses(entry, item)
                    : undefined,
                  bodyCellClass,
                  getCustomCellAttrs(entry, item.index)?.class,
                  {
                    's-table-group-cell': entry.getIsGrouped(),
                    's-table-cell-editing':
                      !entry.getIsGrouped() && isCellEditing(item.editMemoKey, entry.column.id),
                    's-table-cell-dirty':
                      !entry.getIsGrouped() &&
                      Boolean(editingApi?.isCellDirty(entry.row.id, entry.column.id)),
                    's-table-cell-ellipsis':
                      !entry.getIsGrouped() && isEllipsisColumn(entry.column.id),
                    's-table-cell-auto-height':
                      !entry.getIsGrouped() && isAutoHeightColumn(entry.column.id),
                    's-table-cell-last': entry.column.id === lastVisibleColumnId,
                    's-table-column-sort': Boolean(entry.column.getIsSorted()),
                  },
                ]"
                v-bind="getMergedCellAttrs(entry, item.index)"
                :style="[
                  getFixedStyle(entry.column.id),
                  getAlignStyle(entry.column.id),
                  entry.getIsGrouped() ? undefined : getTreeIndentStyle(entry, item.row),
                  bodyCellStyle,
                  getCustomCellAttrs(entry, item.index)?.style,
                ]"
                :data-row-index="item.index"
                :data-col-index="getColIndex(entry.column.id)"
                :data-row-id="entry.row.id"
                :data-column-id="entry.column.id"
                :tabindex="ctx.keyboardNavigation ? -1 : undefined"
              >
                <span v-if="entry.getIsGrouped()" class="s-table-group-cell-inner">
                  <button
                    type="button"
                    :class="[
                      's-table-expand-trigger',
                      { 's-table-expand-trigger-expanded': item.flags & ROW_FLAG_EXPANDED },
                    ]"
                    :aria-label="locale.accessibility.expandTrigger"
                    :aria-expanded="Boolean(item.flags & ROW_FLAG_EXPANDED)"
                    @click.stop="item.row.toggleExpanded()"
                  >
                    <ExpandIcon />
                  </button>
                  <span class="s-table-group-cell-value">
                    <CachedCellContent :state="getCellRenderState(entry, item)" />
                  </span>
                  <span class="s-table-group-cell-count">({{ getGroupLeafCount(item.row) }})</span>
                </span>
                <CellEditor
                  v-else-if="editingApi && isCellEditing(item.editMemoKey, entry.column.id)"
                  :record="editingApi.resolvePatchedRecord(entry.row.id, item.row.original)"
                  :row-key="item.publicRowKey"
                  :row-index="item.index"
                  :column-id="entry.column.id"
                  :raw-column="getRawColumn(entry.column.id)"
                  :editor-type="getEditorType(entry.column.id)"
                  :commit-on-blur="editingApi.commitOnBlur"
                  :get-draft-value="editingApi.getDraftValue"
                  :get-validation-error="editingApi.getValidationError"
                  :on-set-value="editingApi.onSetValue"
                  :on-commit="editingApi.onCommit"
                  :on-cancel="editingApi.onCancel"
                  :on-navigate-after-commit="editingApi.onNavigateAfterCommit"
                >
                  <template v-if="$slots.cellEditor" #editor="scope">
                    <slot name="cellEditor" v-bind="scope" />
                  </template>
                </CellEditor>
                <template
                  v-else-if="
                    isPlainTextCell(entry.column.id) &&
                    !entry.getIsAggregated?.() &&
                    !entry.getIsPlaceholder?.()
                  "
                  >{{ formatPlainCellValue(getDisplayCellValue(entry)) }}</template
                >
                <CachedCellContent v-else :state="getCellRenderState(entry, item)" />
              </td>
            </template>
          </template>
        </tr>
        <tr
          v-if="$slots.expandedRowRender && item.flags & ROW_FLAG_EXPANDED"
          :ref="item.expandedRef"
          :role="virtualApi?.enabled ? 'row' : undefined"
          :class="['s-table-expanded-row', { 's-table-expanded-row-virtual': item.expandedStyle }]"
          :style="item.expandedStyle"
        >
          <td :key="item.key" :colspan="colSpan" class="s-table-expanded-cell">
            <slot
              name="expandedRowRender"
              :record="item.row.original"
              :index="item.index"
              :expanded="true"
            />
          </td>
        </tr>
      </template>
    </template>
    <Tooltip
      :open="tooltipOpen"
      :reference="tooltipTarget"
      :content="tooltipContent"
      :get-container="getPopupContainer"
    />
  </tbody>
</template>
<script lang="ts" setup generic="TData extends RowData = RowData">
import { computed, proxyRefs, toRefs, useTemplateRef, watch } from 'vue';
import Empty from '../empty/index.vue';
import type { Cell, Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type {
  BodyEditingApi,
  BodyVirtualApi,
  STableRenderedColumn,
  STableSlots,
} from '../../types';
import { injectTableBodyContext, injectTablePresentationContext } from '../../context/table';
import { useLocales } from '../../locales/useLocales';
import { createFixedColumnStyleAccessors } from '../../utils/columnMetrics';
import { useFlipDropAnimation } from '../../utils/useFlipAnimation';
import { useBodyCellAttrs } from './useBodyCellAttrs';
import { useBodyTooltip } from './useBodyTooltip';
import CellEditor from './CellEditor.vue';
import CachedCellContent from './CachedCellContent';
import { useBodyEventDelegation } from './useBodyEventDelegation';
import { useBodyRowRendering } from './useBodyRowRendering';
import { useBodyRowDragGesture } from './useBodyRowDragGesture';
import { useBodyCellRenderState } from './useBodyCellRenderState';
import { usePinnedRowMeasurements } from './usePinnedRowMeasurements';
import { ExpandIcon } from '../icon';
import { createCellRangePresentation } from './useCellRangePresentation';
import { useRowRenderItems, ROW_FLAG_EXPANDED, ROW_FLAG_GROUPED } from './useRowRenderItems';
import { useBodyColumnFeatures } from './useBodyColumnFeatures';
import { useEditingFocus } from './useEditingFocus';
import { Tooltip } from '../../ui/tooltip';

/** 仅保留驱动渲染窗口的 9 个核心数据 props；配置、回调与事件均由 TableBodyContext 注入。 */
const props = withDefaults(
  defineProps<{
    rows?: Row<TableFeatures, TData>[];
    topRows?: Row<TableFeatures, TData>[];
    centerRows?: Row<TableFeatures, TData>[];
    bottomRows?: Row<TableFeatures, TData>[];
    colSpan?: number;
    virtualApi?: BodyVirtualApi;
    editingApi?: BodyEditingApi<TData>;
    visibleColumnIds?: string[];
    renderedColumns?: STableRenderedColumn[];
  }>(),
  {
    rows: () => [],
    topRows: () => [],
    centerRows: () => [],
    bottomRows: () => [],
    colSpan: 1,
    virtualApi: undefined,
    editingApi: undefined,
    visibleColumnIds: () => [],
    renderedColumns: () => [],
  }
);

defineSlots<Pick<STableSlots<TData>, 'empty' | 'expandedRowRender' | 'cellEditor' | 'groupRow'>>();

// Context 只在顶层解包 Ref，避免把列、样式和 TanStack 对象递归代理成深层 Proxy。
const tablePresentationContext = injectTablePresentationContext<TData>();
const bodyContext = injectTableBodyContext<TData>();
const getPopupContainer = tablePresentationContext.getPopupContainer;
const tableCtx = proxyRefs(tablePresentationContext);
const ctx = proxyRefs(bodyContext);
const locale = useLocales();
const tbodyRef = useTemplateRef<HTMLTableSectionElement>('tbodyRef');
const { topRows, bottomRows } = toRefs(props);

/** 主行共用稳定函数 ref，避免虚拟窗口每次变化都让仍在屏内的行重复注销和测量。 */
const mainElementRef = (el: unknown) => props.virtualApi?.measureElement(el as Element | null);
const expandedElementRefCache = new WeakMap<Row<TableFeatures, TData>, (el: unknown) => void>();

/** 每个 TanStack Row 只创建一次详情行 ref；WeakMap 让缓存随 Row 模型自动回收。 */
const getExpandedElementRef = (row: Row<TableFeatures, TData>) => {
  const cached = expandedElementRefCache.get(row);
  if (cached) return cached;
  const rowId = row.id;
  const elementRef = (el: unknown) =>
    props.virtualApi?.measureExpandedElement(rowId, el as Element | null);
  expandedElementRefCache.set(row, elementRef);
  return elementRef;
};

const { getPinnedStyle, topPinnedHeight } = usePinnedRowMeasurements({
  tbodyRef,
  topRows,
  bottomRows,
  fixedHeader: bodyContext.fixedHeader,
  enabled: computed(() => topRows.value.length > 0 || bottomRows.value.length > 0),
});

const { getRangeClasses, getRowRangeMemoKey } = createCellRangePresentation<TData>({
  getCellRange: () => ctx.cellRange,
  getCellSelectionRanges: () => ctx.cellSelectionRanges,
  getColumnIndex: (columnId) => getColIndex(columnId),
  getCellRangeEnabled: () => ctx.cellRangeEnabled,
  getFocusedCell: () => ctx.getFocusedCell(),
});

const rowRenderItemsProps = {
  get topRows() {
    return props.topRows;
  },
  get centerRows() {
    return props.centerRows;
  },
  get bottomRows() {
    return props.bottomRows;
  },
  get virtualApi() {
    return props.virtualApi;
  },
  get editingApi() {
    return props.editingApi;
  },
  get rowClassName() {
    return ctx.rowClassName;
  },
  get rowStyle() {
    return ctx.rowStyle;
  },
  get customRow() {
    return ctx.customRow;
  },
  get isRowSelected() {
    return ctx.isRowSelected;
  },
  get rowDragTrigger() {
    return ctx.rowDragTrigger;
  },
  get canRowDrag() {
    return ctx.canRowDrag;
  },
};

const { renderItems } = useRowRenderItems<TData>({
  props: rowRenderItemsProps,
  getDragRowFromIndex: () => ctx.dragRowFromIndex,
  getDragRowOverIndex: () => ctx.dragRowOverIndex,
  getDropPosition: () => ctx.dragRowDropPosition,
  getDragSourceRowIds: () => ctx.dragRowSourceIds,
  getPinnedStyle,
  getTopPinnedHeight: () => topPinnedHeight.value,
  getRowRangeMemoKey,
  mainElementRef,
  getExpandedElementRef,
});

// 动态行高 + DOM 行池复用下，同一 <tr> 被新行复用时不会重新触发函数 ref，
// 在 post 阶段仅对 data-row-id 发生切换的池槽补测一次实际高度。
const measuredRowIdByElement = new WeakMap<HTMLElement, string>();
watch(
  renderItems,
  () => {
    const virtualApi = props.virtualApi;
    if (!virtualApi?.enabled || virtualApi.fixedRowHeight != null) return;
    const body = tbodyRef.value;
    if (!body) return;
    const rowElements = body.querySelectorAll<HTMLElement>(
      ':scope > tr.s-table-row-virtual[data-index]'
    );
    for (let i = 0; i < rowElements.length; i++) {
      const el = rowElements[i]!;
      const rowId = el.getAttribute('data-row-id') ?? '';
      if (measuredRowIdByElement.get(el) === rowId) continue;
      measuredRowIdByElement.set(el, rowId);
      virtualApi.measureElement(el);
    }
  },
  { flush: 'post' }
);

const lastVisibleColumnId = computed(() => props.visibleColumnIds.at(-1));

/**
 * 没有任何可见列时（`columns: []`、列全部 `hidden`、或列可见性切换到空），
 * 每个 `<tr>` 都没有 `<td>`，整张表会塌缩成 2px 高的边框线：数据行存在但完全不可见，
 * 用户看到的是「表格消失了」而不是「没有可显示的列」。
 * 此时按空态渲染，让表格保持可感知的高度与明确的状态提示。
 */
const hasVisibleColumns = computed(() => props.visibleColumnIds.length > 0);
const showEmptyRow = computed(() => props.rows.length === 0 || !hasVisibleColumns.value);

const { getFixedClassName, getFixedStyle } = createFixedColumnStyleAccessors(
  tablePresentationContext.fixedColumnStyles,
  'body'
);

const {
  getTreeIndentStyle,
  getColIndex,
  isColumnSpacer,
  getGroupLeafCount,
  getGroupRowContext,
  getRenderedCells,
} = useBodyRowRendering<TData>({
  props: {
    get renderedColumns() {
      return props.renderedColumns;
    },
    get visibleColumnIds() {
      return props.visibleColumnIds;
    },
    get treeIndentSize() {
      return ctx.treeIndentSize;
    },
    get cellRenderToken() {
      return ctx.cellRenderToken;
    },
    get dataSourceToken() {
      return ctx.dataSourceToken;
    },
  },
  getColumnById: (columnId) => tableCtx.getColumnById(columnId),
});

const {
  rememberRowDragOrigin,
  clearRowDragOrigin,
  consumeRowDragClick,
  handleBodyDragEnd,
  handleRowDragStartEvent,
} = useBodyRowDragGesture({
  tbodyRef,
  onRowDragEnd: () => ctx.onRowDragEnd(),
  trigger: () => ctx.rowDragTrigger,
  onRowDragStart: (rowIndex, event) => ctx.onRowDragStart(rowIndex, event),
});

const {
  handleBodyClick,
  handleBodyContextmenu,
  handleBodyDblclick,
  handleBodyDragover,
  handleBodyFocusin,
  handleBodyKeydown,
  handleBodyMousedown,
  handleBodyMouseout,
  handleBodyMouseover,
} = useBodyEventDelegation<TData>({
  getRows: () => props.rows,
  getColumnIndex: getColIndex,
  getKeyboardNavigation: () => ctx.keyboardNavigation,
  getCellRangeEnabled: () => ctx.cellRangeEnabled,
  getFocusedCell: bodyContext.getFocusedCell,
  getDragRowFromIndex: () => ctx.dragRowFromIndex,
  consumeDragClick: consumeRowDragClick,
  onCellRangeMousedown: bodyContext.onCellRangeMousedown,
  onCellRangeMouseenter: bodyContext.onCellRangeMouseenter,
  onCellRangeFocus: bodyContext.onCellRangeFocus,
  onCellRangeContextMenu: bodyContext.onCellRangeContextMenu,
  onCellRangeSelectAll: bodyContext.onCellRangeSelectAll,
  onCellRangeMove: bodyContext.onCellRangeMove,
  onCellRangeExtend: bodyContext.onCellRangeExtend,
  onCellRangeExtendToEdge: bodyContext.onCellRangeExtendToEdge,
  onCellRangeClear: bodyContext.onCellRangeClear,
  onTabNavigate: bodyContext.onTabNavigate,
  onBoundaryNavigate: bodyContext.onNavigateCell,
  onStartKeyboardEdit: bodyContext.onStartKeyboardEdit,
  onClearKeyboardEdit: bodyContext.onClearKeyboardEdit,
  onRowDragOver: bodyContext.onRowDragOver,
  emit: bodyContext.onBodyEvent,
});

const cellRangeEnabled = computed(() => ctx.cellRangeEnabled);

const { getAlignStyle, isPlainTextCell, hasSpanning } = useBodyColumnFeatures<TData>({
  getVisibleColumnIds: () => props.visibleColumnIds,
  getColumnById: (columnId) => tableCtx.getColumnById(columnId),
});

const formatPlainCellValue = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value);

const getDisplayCellValue = (cell: {
  row: { id: string };
  column: { id: string };
  getValue: () => unknown;
}) =>
  props.editingApi
    ? props.editingApi.getCellValue(cell.row.id, cell.column.id, () => cell.getValue())
    : cell.getValue();

const { bodyCellClass, bodyCellStyle, getCustomCellAttrs } = useBodyCellAttrs<TData>({
  getCustomCell: () => ctx.customCell,
  getColumnById: (columnId) => tableCtx.getColumnById(columnId),
  getBodyCellClass: () => tableCtx.classes?.bodyCell,
  getBodyCellStyle: () => tableCtx.styles?.bodyCell,
});

/** 合并 customCell 与内置单元格合并（colspan/rowspan）；无合并列时零额外对象分配。 */
const getMergedCellAttrs = (
  cell: Cell<TableFeatures, TData>,
  rowIndex: number
): Record<string, unknown> | undefined => {
  const custom = getCustomCellAttrs(cell, rowIndex)?.attrs;
  if (!hasSpanning.value) return custom;
  const colSpan = cell.getColSpan();
  const rowSpan = cell.getRowSpan();
  if (colSpan <= 1 && rowSpan <= 1) return custom;
  const merged: Record<string, unknown> = custom ? { ...custom } : {};
  if (colSpan > 1) merged.colspan = colSpan;
  if (rowSpan > 1) merged.rowspan = rowSpan;
  return merged;
};

const getRawColumn = (columnId: string) => tableCtx.getColumnById(columnId);
const getEditorType = (columnId: string) => getRawColumn(columnId)?.editor ?? 'text';

const handleBodyMousedownCapture = (event: MouseEvent) => {
  rememberRowDragOrigin(event);
  handleBodyMousedown(event);
};

/** focusin 需要同时驱动框选锚点收敛与省略号 Tooltip 展示，合并为单一路由。 */
const handleBodyFocusIn = (event: FocusEvent) => {
  handleBodyFocusin(event);
  handleTooltipOver(event);
};

const isEllipsisColumn = (columnId: string) => Boolean(getRawColumn(columnId)?.ellipsis);
const isAutoHeightColumn = (columnId: string) => {
  const column = getRawColumn(columnId);
  return Boolean(column?.autoHeight) && !column?.ellipsis;
};

const { tooltipTarget, tooltipContent, tooltipOpen, handleTooltipOver, handleTooltipOut } =
  useBodyTooltip<TData>({ tbodyRef, props, getColumnById: getRawColumn });

const cellRenderStateProps = {
  get cellRenderToken() {
    return ctx.cellRenderToken;
  },
  get dataSourceToken() {
    return ctx.dataSourceToken;
  },
  get visibleColumnIds() {
    return props.visibleColumnIds;
  },
  get ignoreCellKey() {
    return ctx.ignoreCellKey;
  },
  get editingApi() {
    return props.editingApi;
  },
};

const { getCellRenderState, isCellEditing } = useBodyCellRenderState<TData>({
  getProps: () => cellRenderStateProps,
});

useEditingFocus({
  getEditingTarget: () => props.editingApi?.target ?? null,
  getVirtualItems: () => props.virtualApi?.items ?? [],
  tbodyRef,
});

const { handleDrop: handleRowDrop } = useFlipDropAnimation({
  containerRef: tbodyRef,
  selector: '.s-table-row[data-row-key]',
  axis: 'y',
  getKey: (el) => el.dataset.rowKey,
  duration: ctx.animateRowDrag ? ctx.animateRowDrag.duration : undefined,
  easing: ctx.animateRowDrag ? ctx.animateRowDrag.easing : undefined,
  canAnimate: () =>
    Boolean(ctx.animateRowDrag) &&
    !props.virtualApi?.enabled &&
    ctx.dragRowFromIndex >= 0 &&
    ctx.dragRowOverIndex >= 0 &&
    ctx.dragRowFromIndex !== ctx.dragRowOverIndex,
  onDrop: () => ctx.onRowDrop(),
});
</script>
