<template>
  <tbody
    ref="tbodyRef"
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
    @focusin.capture="handleTooltipOver"
    @focusout.capture="handleTooltipOut"
    @dblclick="handleBodyDblclick"
    @keydown="handleBodyKeydown"
  >
    <tr v-if="rows.length === 0">
      <td :colspan="colSpan" class="s-table-cell s-table-empty-cell">
        <Empty>
          <slot name="empty" />
        </Empty>
      </td>
    </tr>
    <template v-for="item in renderItems" :key="item.key">
      <tr
        v-if="
          virtualApi?.enabled &&
          virtualApi.topSpacerHeight > 0 &&
          item.sectionIndex === 0 &&
          (item.section === 'center' || (item.section === 'bottom' && renderedCenterCount === 0))
        "
        aria-hidden="true"
      >
        <td
          :colspan="colSpan"
          class="s-table-cell s-table-virtual-spacer-cell"
          :style="{ height: virtualApi.topSpacerHeight + 'px', contain: 'strict' }"
        />
      </tr>
      <tr
        v-if="
          virtualApi?.enabled &&
          virtualApi.bottomSpacerHeight > 0 &&
          item.section === 'bottom' &&
          item.sectionIndex === 0
        "
        aria-hidden="true"
      >
        <td
          :colspan="colSpan"
          class="s-table-cell s-table-virtual-spacer-cell"
          :style="{ height: virtualApi.bottomSpacerHeight + 'px', contain: 'strict' }"
        />
      </tr>
      <tr
        :ref="item.ref"
        :draggable="
          rowDragTrigger === 'row' && props.canRowDrag?.(item.index) !== false ? 'true' : undefined
        "
        @dragstart="handleRowDragStartEvent"
        :data-index="item.dataIndex"
        :data-row-index="item.index"
        :data-row-id="item.row.id"
        :data-row-key="item.publicRowKey"
        v-bind="item.rowAttrs?.attrs"
        :class="[item.rowClasses, item.rowAttrs?.class]"
        :style="[item.rowAttrs?.style, item.rowStyle, item.pinnedStyle]"
      >
        <td
          v-if="item.flags & ROW_FLAG_GROUPED && $slots.groupRow"
          :colspan="colSpan"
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
              v-else-if="entry.getIsGrouped()"
              :class="[
                's-table-cell',
                's-table-group-cell',
                getFixedClassName(entry.column.id),
                bodyCellClass,
                getCustomCellAttrs(entry, item.index)?.class,
                { 's-table-cell-last': entry.column.id === lastVisibleColumnId },
              ]"
              :style="[
                getFixedStyle(entry.column.id),
                getAlignStyle(entry.column.id),
                bodyCellStyle,
                getCustomCellAttrs(entry, item.index)?.style,
              ]"
              v-bind="getCustomCellAttrs(entry, item.index)?.attrs"
              :data-row-index="item.index"
              :data-col-index="getColIndex(entry.column.id)"
              :data-row-id="entry.row.id"
              :data-column-id="entry.column.id"
              :tabindex="keyboardNavigation ? -1 : undefined"
            >
              <span class="s-table-group-cell-inner">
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
            </td>
            <td
              v-else-if="isSimpleCell(entry.column.id)"
              :class="[
                's-table-cell',
                getFixedClassName(entry.column.id),
                cellRangeEnabled ? getRangeClasses(entry, item) : undefined,
                bodyCellClass,
                getCustomCellAttrs(entry, item.index)?.class,
                {
                  's-table-cell-ellipsis': isEllipsisColumn(entry.column.id),
                  's-table-cell-auto-height': isAutoHeightColumn(entry.column.id),
                  's-table-cell-last': entry.column.id === lastVisibleColumnId,
                },
              ]"
              v-bind="getCustomCellAttrs(entry, item.index)?.attrs"
              :style="[
                getFixedStyle(entry.column.id),
                getAlignStyle(entry.column.id),
                getTreeIndentStyle(entry, item.row),
                bodyCellStyle,
                getCustomCellAttrs(entry, item.index)?.style,
              ]"
              :data-row-index="item.index"
              :data-col-index="getColIndex(entry.column.id)"
              :data-row-id="entry.row.id"
              :data-column-id="entry.column.id"
              :tabindex="keyboardNavigation ? -1 : undefined"
            >
              <CachedCellContent :state="getCellRenderState(entry, item)" />
            </td>
            <BodyCell
              v-else
              :cell="entry"
              :record="item.row.original"
              :row-key="item.publicRowKey"
              :row-index="item.index"
              :col-index="getColIndex(entry.column.id)"
              :fixed-class-name="getFixedClassName(entry.column.id)"
              :is-last-column="entry.column.id === lastVisibleColumnId"
              :fixed-style="getFixedStyle(entry.column.id)"
              :align-style="getAlignStyle(entry.column.id)"
              :tree-indent-style="getTreeIndentStyle(entry, item.row)"
              :range-classes="cellRangeEnabled ? getRangeClasses(entry, item) : undefined"
              :resolve-cell-props="bodyColumnFeatures.onCellMap.get(entry.column.id)"
              :body-cell-class="bodyCellClass"
              :body-cell-style="bodyCellStyle"
              :editing="isCellEditing(item.editMemoKey, entry.column.id)"
              :edit-value="item.editMemoKey?.values[entry.column.id]"
              :editor-type="getEditorType(entry.column.id)"
              :commit-on-blur="editingApi?.commitOnBlur"
              :raw-column="getRawColumn(entry.column.id)"
              :focusable="keyboardNavigation"
              :on-set-edit-value="editingApi?.onSetValue"
              :on-commit-edit="editingApi?.onCommit"
              :on-cancel-edit="editingApi?.onCancel"
              :cell-render-state="getCellRenderState(entry, item)"
              :custom-attrs="getCustomCellAttrs(entry, item.index)"
              :ellipsis="isEllipsisColumn(entry.column.id)"
              :auto-height="isAutoHeightColumn(entry.column.id)"
            >
              <template v-if="$slots.cellEditor" #editor="scope">
                <slot name="cellEditor" v-bind="scope" />
              </template>
            </BodyCell>
          </template>
        </template>
      </tr>
      <tr
        v-if="props.renderExpandedRow && item.flags & ROW_FLAG_EXPANDED"
        :ref="item.expandedRef"
        class="s-table-expanded-row"
      >
        <td :colspan="colSpan" class="s-table-expanded-cell">
          <slot
            name="expandedRowRender"
            :record="item.row.original"
            :index="item.index"
            :expanded="true"
          />
        </td>
      </tr>
    </template>
    <tr
      v-if="virtualApi?.enabled && virtualApi.bottomSpacerHeight > 0 && bottomRows.length === 0"
      aria-hidden="true"
    >
      <td
        :colspan="colSpan"
        class="s-table-cell s-table-virtual-spacer-cell"
        :style="{ height: virtualApi.bottomSpacerHeight + 'px', contain: 'strict' }"
      />
    </tr>
    <Tooltip
      :open="tooltipOpen"
      :reference="tooltipTarget"
      :content="tooltipContent"
      :get-container="getPopupContainer"
    />
  </tbody>
</template>
<script lang="ts" setup generic="TData extends RowData = RowData">
import { computed, proxyRefs, toRefs, useTemplateRef, type CSSProperties } from 'vue';
import Empty from '../empty/index.vue';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type { BodyEditingApi, BodyVirtualApi, STableSlots } from '../../types';
import { injectTableBodyContext, injectTablePresentationContext } from '../../context/table';
import { useLocales } from '../../locales/useLocales';
import { createFixedColumnStyleAccessors } from '../../utils/columnMetrics';
import { useBodyCellAttrs } from './useBodyCellAttrs';
import { useBodyTooltip } from './useBodyTooltip';
import { useFlipDropAnimation } from '../../interaction/useFlipAnimation';
import BodyCell from './BodyCell.vue';
import CachedCellContent from './CachedCellContent';
import { useBodyEventDelegation, type BodyEventMap } from './useBodyEventDelegation';
import { useBodyRowRendering } from './useBodyRowRendering';
import { useBodyRowDragGesture } from './useBodyRowDragGesture';
import { useBodyCellRenderState } from './useBodyCellRenderState';
import { usePinnedRowMeasurements } from './usePinnedRowMeasurements';
import type { STableRenderedColumn } from '../../types';
import ExpandIcon from '../icon/ExpandIcon.vue';
import { createCellRangePresentation } from './useCellRangePresentation';
import { useRowRenderItems, ROW_FLAG_EXPANDED, ROW_FLAG_GROUPED } from './useRowRenderItems';
import { useBodyColumnFeatures } from './useBodyColumnFeatures';
import { useEditingFocus } from './useEditingFocus';
import { Tooltip } from '../../ui/tooltip';

/** 虚拟滚动 API（父层预计算直传，保持热路径稳定性）。 */
const props = withDefaults(
  defineProps<{
    rows?: Row<TableFeatures, TData>[];
    topRows?: Row<TableFeatures, TData>[];
    centerRows?: Row<TableFeatures, TData>[];
    bottomRows?: Row<TableFeatures, TData>[];
    colSpan?: number;
    /** 虚拟滚动 API（enabled / items / spacers / 测量函数）。 */
    virtualApi?: BodyVirtualApi;
    /** 编辑 API（状态快照 / 提交 / 取消）。 */
    editingApi?: BodyEditingApi;
    /** 行点击回调（row 模式）。 */
    /** 可见列 ID 列表（用于列索引查找）。 */
    visibleColumnIds?: string[];
    /** 树节点每层缩进宽度；未启用树形数据时为 undefined。 */
    treeIndentSize?: number;
    /** 仅在叶子列单元格渲染器变化时更新的稳定 token。 */
    cellRenderToken?: ReadonlyMap<string, readonly unknown[]>;
    /** 数据数组身份变化时失效 Cell context；普通表格状态变化保持稳定。 */
    dataSourceToken?: readonly TData[];
    /** 行拖拽排序动画配置；false 表示关闭，对象可自定义时长与缓动。 */
    animateRowDrag?: import('../../utils/dragAnimation').ResolvedDragAnimation;
    /** 是否渲染详情兄弟行。 */
    renderExpandedRow?: boolean;
    rowClassName?: string | ((record: TData, rowIndex: number) => string | undefined);
    rowStyle?: CSSProperties | ((record: TData, rowIndex: number) => CSSProperties | undefined);
    customRow?: (record: TData, rowIndex: number) => Record<string, unknown> | undefined;
    customCell?: (
      record: TData,
      rowIndex: number,
      column: import('../../types').STableColumn<TData>
    ) => Record<string, unknown> | undefined;
    isRowSelected?: (row: Row<TableFeatures, TData>) => boolean;
    renderedColumns?: STableRenderedColumn[];
    keyboardNavigation?: boolean;
    fixedHeader?: boolean;
    ignoreCellKey?: boolean;
    rowDragTrigger?: 'handle' | 'row';
    /** 整行拖拽权限；仅 trigger=row 时消费，用于同步禁用态。 */
    canRowDrag?: (rowIndex: number) => boolean;
    onRowDragStart?: (rowIndex: number, event: DragEvent) => boolean | void;
    /** Tab / Shift+Tab 跨单元格移动；返回 false 时交给浏览器离开表格。 */
    onTabNavigate?: (rowIndex: number, columnIndex: number, backwards: boolean) => boolean;
    /** 虚拟窗口边缘的跨窗口单元格导航。 */
    onNavigateCell?: (
      rowIndex: number,
      columnIndex: number,
      direction: 'up' | 'down' | 'left' | 'right'
    ) => boolean;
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
    cellRenderToken: () => new Map(),
    dataSourceToken: () => [],
    animateRowDrag: false,
    renderExpandedRow: false,
    renderedColumns: () => [],
    keyboardNavigation: true,
    fixedHeader: false,
  }
);

// Context 只在顶层解包 Ref，避免把列、样式和 TanStack 对象递归代理成深层 Proxy。
const tablePresentationContext = injectTablePresentationContext<TData>();
const getPopupContainer = tablePresentationContext.getPopupContainer;
const tableCtx = proxyRefs(tablePresentationContext);
const ctx = proxyRefs(injectTableBodyContext());
const locale = useLocales();
const tbodyRef = useTemplateRef<HTMLTableSectionElement>('tbodyRef');
const { topRows, bottomRows, fixedHeader } = toRefs(props);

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

defineSlots<Pick<STableSlots<TData>, 'empty' | 'expandedRowRender' | 'cellEditor' | 'groupRow'>>();

const emit = defineEmits<BodyEventMap<TData>>();

const { getPinnedStyle } = usePinnedRowMeasurements({
  tbodyRef,
  topRows,
  bottomRows,
  fixedHeader,
  enabled: computed(() => topRows.value.length > 0 || bottomRows.value.length > 0),
});

const { getRangeClasses, getRowRangeMemoKey } = createCellRangePresentation<TData>({
  getCellRange: () => ctx.cellRange,
  getCellRangeEnabled: () => ctx.cellRangeEnabled,
  getFocusedCell: () => ctx.getFocusedCell(),
});

const { renderItems } = useRowRenderItems<TData>({
  props,
  getDragRowFromIndex: () => ctx.dragRowFromIndex,
  getDragRowOverIndex: () => ctx.dragRowOverIndex,
  getDropPosition: () => ctx.dragRowDropPosition,
  getDragSourceRowIds: () => ctx.dragRowSourceIds,
  getPinnedStyle,
  getRowRangeMemoKey,
  mainElementRef,
  getExpandedElementRef,
});

const renderedCenterCount = computed(() =>
  props.virtualApi?.enabled ? props.virtualApi.items.length : props.centerRows.length
);

/** 可见叶子列的最后一列；横向虚拟化时用于隐藏滚动边缘残留的内部边框。 */
const lastVisibleColumnId = computed(() => props.visibleColumnIds.at(-1));

const { getFixedClassName, getFixedStyle } = createFixedColumnStyleAccessors(
  tablePresentationContext.fixedColumnStyles,
  'body'
);

// 行渲染辅助逻辑（树缩进、列索引、分组行、可见单元格）见 useBodyRowRendering。
const {
  getTreeIndentStyle,
  getColIndex,
  isColumnSpacer,
  getGroupLeafCount,
  getGroupRowContext,
  getRenderedCells,
} = useBodyRowRendering<TData>({
  props,
  getColumnById: (columnId) => tableCtx.getColumnById(columnId),
});

// 整行拖拽手势（起点记录 / 附带 click 抑制）见 useBodyRowDragGesture。
const {
  rememberRowDragOrigin,
  clearRowDragOrigin,
  consumeRowDragClick,
  handleBodyDragEnd,
  handleRowDragStartEvent,
} = useBodyRowDragGesture({
  tbodyRef,
  onRowDragEnd: () => ctx.onRowDragEnd(),
  trigger: () => props.rowDragTrigger,
  onRowDragStart: (rowIndex, event) => props.onRowDragStart?.(rowIndex, event),
});

const {
  handleBodyClick,
  handleBodyContextmenu,
  handleBodyDblclick,
  handleBodyDragover,
  handleBodyKeydown,
  handleBodyMousedown,
  handleBodyMouseout,
  handleBodyMouseover,
} = useBodyEventDelegation<TData>({
  getRows: () => props.rows,
  getColumnIndex: getColIndex,
  getKeyboardNavigation: () => props.keyboardNavigation,
  getCellRangeEnabled: () => ctx.cellRangeEnabled,
  getFocusedCell: () => ctx.getFocusedCell(),
  getDragRowFromIndex: () => ctx.dragRowFromIndex,
  consumeDragClick: consumeRowDragClick,
  onCellRangeMousedown: (rowId, columnId, event) =>
    ctx.onCellRangeMousedown(rowId, columnId, event),
  onCellRangeMouseenter: (rowId, columnId, event) =>
    ctx.onCellRangeMouseenter(rowId, columnId, event),
  onCellRangeSelectAll: () => ctx.onCellRangeSelectAll(),
  onCellRangeMove: (direction) => ctx.onCellRangeMove(direction),
  onCellRangeExtend: (direction) => ctx.onCellRangeExtend(direction),
  onCellRangeExtendToEdge: (direction) => ctx.onCellRangeExtendToEdge(direction),
  onCellRangeClear: () => ctx.onCellRangeClear(),
  onTabNavigate: (rowIndex, columnIndex, backwards) =>
    props.onTabNavigate?.(rowIndex, columnIndex, backwards) ?? false,
  onBoundaryNavigate: (rowIndex, columnIndex, direction) =>
    props.onNavigateCell?.(rowIndex, columnIndex, direction) ?? false,
  onRowDragOver: (rowIndex, event) => ctx.onRowDragOver(rowIndex, event),
  emit,
});

/** 是否启用框选（cell 或 row 模式）。关闭时热路径完全不进入 range class 计算。 */
const cellRangeEnabled = computed(() => ctx.cellRangeEnabled);

const { bodyColumnFeatures, getAlignStyle, isSimpleCell } = useBodyColumnFeatures<TData>({
  getVisibleColumnIds: () => props.visibleColumnIds,
  getColumnById: (columnId) => tableCtx.getColumnById(columnId),
});

const { bodyCellClass, bodyCellStyle, getCustomCellAttrs } = useBodyCellAttrs<TData>({
  getCustomCell: () => props.customCell,
  getColumnById: (columnId) => tableCtx.getColumnById(columnId),
  getBodyCellClass: () => tableCtx.classes?.bodyCell,
  getBodyCellStyle: () => tableCtx.styles?.bodyCell,
});

const getEditorType = (columnId: string) => tableCtx.getColumnById(columnId)?.editor ?? 'text';
const getRawColumn = (columnId: string) => tableCtx.getColumnById(columnId);

/**
 * 捕获阶段同时记录拖拽起点并交给框选逻辑：拖拽句柄与可拖拽控件由框选排除规则
 * 跳过，避免拖拽手势顺带选中整行单元格。
 */
const handleBodyMousedownCapture = (event: MouseEvent) => {
  rememberRowDragOrigin(event);
  handleBodyMousedown(event);
};

const isEllipsisColumn = (columnId: string) => Boolean(getRawColumn(columnId)?.ellipsis);
const isAutoHeightColumn = (columnId: string) => {
  const column = getRawColumn(columnId);
  return Boolean(column?.autoHeight) && !column?.ellipsis;
};

const { tooltipTarget, tooltipContent, tooltipOpen, handleTooltipOver, handleTooltipOut } =
  useBodyTooltip<TData>({ tbodyRef, props, getColumnById: getRawColumn });

const { getCellRenderState, isCellEditing } = useBodyCellRenderState<TData>({
  getProps: () => props,
});

useEditingFocus({
  getEditingState: () => props.editingApi?.state ?? null,
  getVirtualItems: () => props.virtualApi?.items ?? [],
  tbodyRef,
});

// ==================== 行拖拽排序动画（FLIP） ====================

const { handleDrop: handleRowDrop } = useFlipDropAnimation({
  containerRef: tbodyRef,
  selector: '.s-table-row[data-row-key]',
  axis: 'y',
  getKey: (el) => el.dataset.rowKey,
  duration: props.animateRowDrag ? props.animateRowDrag.duration : undefined,
  easing: props.animateRowDrag ? props.animateRowDrag.easing : undefined,
  canAnimate: () =>
    Boolean(props.animateRowDrag) &&
    ctx.dragRowFromIndex >= 0 &&
    ctx.dragRowOverIndex >= 0 &&
    ctx.dragRowFromIndex !== ctx.dragRowOverIndex,
  onDrop: () => ctx.onRowDrop(),
});
</script>
