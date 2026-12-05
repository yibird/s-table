<template>
  <div
    ref="rootRef"
    :class="[
      's-table',
      `s-table-${size}`,
      {
        's-table-bordered': bordered,
        's-table-striped': striped,
        's-table-resizing': isColumnResizing,
        's-table-column-dragging': isColumnDragging,
        's-table-row-dragging': isRowDragging,
      },
    ]"
    @copy="handleCellRangeCopy"
    @keydown="handleCellRangeCopyShortcut"
  >
    <div v-if="$slots.title || title !== undefined" class="s-table-title">
      <slot v-if="$slots.title" name="title" :current-page-data="currentPageData" />
      <RenderVNode v-else :value="titleContent" />
    </div>
    <Pagination
      v-for="placement in topPaginationPlacements"
      :key="placement"
      v-bind="paginationState"
      :placement="placement"
      @change="handlePaginationChange"
    />
    <div class="s-table-scroll-shell">
      <div
        ref="scrollContainerRef"
        class="s-table-container"
        :tabindex="props.keyboardNavigation ? 0 : undefined"
        role="region"
        :aria-label="resolvedLocale.accessibility.table"
        @focus.self="focusFirstBodyCell"
      >
        <table :style="tableStyle">
          <colgroup>
            <template v-if="renderedColumns.length > 0">
              <col
                v-for="entry in renderedColumns"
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
                v-for="column in visibleLeafColumns"
                :key="column.id"
                :style="column.hasExplicitWidth ? { width: `${column.size}px` } : undefined"
              />
            </template>
          </colgroup>
          <Header
            v-if="showHeader"
            :class="{ 's-table-header-fixed': fixedHeader }"
            :header-groups="headerGroups"
            :rendered-columns="renderedColumns"
          >
            <template v-if="$slots.filterPanel" #filterPanel="scope">
              <slot name="filterPanel" v-bind="scope" />
            </template>
          </Header>
          <Body
            class="s-table-body"
            :rows="rows"
            :top-rows="topRows"
            :center-rows="centerRows"
            :bottom-rows="bottomRows"
            :col-span="visibleLeafColumns.length || 1"
            :virtual-api="virtualApi"
            :editing-api="editingApi"
            :visible-column-ids="visibleColumnIds"
            :rendered-columns="renderedColumns"
            :tree-indent-size="treeIndentSize"
            :cell-render-token="cellRenderToken"
            :data-source-token="dataSource"
            :animate-row-drag="animateRowDrag"
            :render-expanded-row="Boolean($slots.expandedRowRender)"
            :row-class-name="props.rowClassName"
            :row-style="props.rowStyle"
            :custom-row="props.customRow"
            :custom-cell="props.customCell"
            :ignore-cell-key="props.ignoreCellKey"
            :row-drag-trigger="rowDragTrigger"
            :can-row-drag="canDragRow"
            :on-row-drag-start="handleRowDragStart"
            :on-navigate-cell="navigateCell"
            :on-tab-navigate="navigateTab"
            :is-row-selected="isRowSelected"
            :keyboard-navigation="props.keyboardNavigation"
            :fixed-header="fixedHeader"
            @row-context-menu="onRowContextMenu"
            @row-click="onRowClick"
            @row-double-click="onRowDoubleClick"
            @row-mouseenter="onRowMouseenter"
            @row-mouseleave="onRowMouseleave"
            @cell-click="onCellClick"
            @cell-double-click="onCellDoubleClick"
            @cell-context-menu="onCellContextMenu"
            @cell-mouseenter="onCellMouseenter"
            @cell-mouseleave="onCellMouseleave"
            @cell-keydown="onCellKeydown"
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
            v-if="hasColumnFooter"
            :footer-groups="columnFooterGroups"
            :sticky="summaryFixed"
          />
          <Summary
            v-if="$slots.summary"
            :visible-leaf-columns="visibleLeafColumns"
            :sticky="summaryFixed"
          >
            <slot name="summary" />
          </Summary>
        </table>
        <div
          v-if="$slots.scrollToBottom || scrollToBottomEnabled"
          ref="scrollBottomSentinelRef"
          class="s-table-scroll-bottom-sentinel"
          aria-hidden="true"
        />
        <div v-if="isScrollToBottom && $slots.scrollToBottom" class="s-table-scroll-to-bottom">
          <slot name="scrollToBottom" />
        </div>
      </div>
      <div
        v-if="!bordered && hasFixedColumnLeftShadow"
        class="s-table-fixed-column-shadow s-table-fixed-column-shadow-left"
        :style="{ left: fixedColumnShadowStyles.left }"
        aria-hidden="true"
      />
      <div
        v-if="!bordered && hasFixedColumnRightShadow"
        class="s-table-fixed-column-shadow s-table-fixed-column-shadow-right"
        :style="{ right: fixedColumnShadowStyles.right }"
        aria-hidden="true"
      />
    </div>
    <Footer
      v-if="$slots.footer || footer !== undefined"
      :styles="styles?.footer"
      :classes="classes?.footer"
    >
      <slot v-if="$slots.footer" name="footer" v-bind="footerScope" />
      <RenderVNode v-else-if="footerContent !== undefined" :value="footerContent" />
    </Footer>
    <Pagination
      v-for="placement in bottomPaginationPlacements"
      :key="placement"
      v-bind="paginationState"
      :placement="placement"
      @change="handlePaginationChange"
    />
    <Loading v-if="loading">
      <slot name="loading" />
    </Loading>
    <ContextMenu
      v-if="$slots.contextMenu"
      :is-open="contextMenuOpen"
      :pos-x="contextMenuPosX"
      :pos-y="contextMenuPosY"
      :row="contextRow"
      :row-index="contextRowIndex"
      :close="closeContextMenu"
      :aria-label="resolvedLocale.accessibility.contextMenu"
      :theme-style="themeStyle"
      :trigger-node="rootRef"
      :get-popup-container="resolvePopupContainer"
    >
      <template #default="scope">
        <slot name="contextMenu" v-bind="scope" />
      </template>
    </ContextMenu>
  </div>
</template>
<script setup lang="ts" generic="TData extends RowData = RowData">
import {
  computed,
  isReactive,
  nextTick,
  provide,
  shallowRef,
  toRef,
  toRefs,
  useSlots,
  useTemplateRef,
  watch,
} from 'vue';
import { RenderVNode } from './ui/render-vnode';
import type { RowData, Table, TableFeatures } from '@tanstack/vue-table';
import {
  Header,
  Body,
  Footer,
  Summary,
  ColumnFooter,
  Pagination,
  Loading,
  ContextMenu,
} from './components';
import { useTableContent } from './setup/useTableContent';
import {
  useApi,
  useCellRangeBridge,
  useColumnState,
  useDataState,
  useEvents,
  useTableModel,
  useTableProvide,
  useView,
  type STableSetupContext,
} from './setup';
import { resolveCellRangeSelection } from './utils';
import { resolveDragAnimation } from './utils/dragAnimation';
import type { STableEmits, STableProps, STableSlots } from './types';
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
  // VNodeChild 含 boolean，未声明 default 时 Vue 会把缺省值转成 false，
  // 使 `title !== undefined` / `footer !== undefined` 恒成立。
  title: undefined,
  footer: undefined,
  // 保留未提供与显式 false 的区别，否则别名会遮住 cellRangeSelection。
  rangeSelection: undefined,
  columnResizeMode: 'onEnd',
  paginationPlacement: 'bottomEnd',
  keyboardNavigation: true,
  summaryFixed: false,
  locale: () => defaultLocale,
});
defineSlots<STableSlots<TData>>();
// 触底监听器也是启用条件。声明为响应式 prop 而不是 runtime emit，避免 Vue 跳过仅监听器变化的更新。
// emit 仍走 Vue 的事件分发（包括 .once），不手动调用两份回调。
const emit = defineEmits<Omit<STableEmits<TData>, 'scrollToBottom'>>() as import('vue').EmitFn<
  STableEmits<TData>
>;
const slots = useSlots();
const resolvedLocale = computed(() => mergeLocale(props.locale));
const rootRef = useTemplateRef<HTMLElement>('rootRef');
/** 统一解析浮层容器；无效节点回退到触发元素所在文档的 body。 */
const resolvePopupContainer = (trigger: HTMLElement): HTMLElement => {
  const container = props.getPopupContainer?.(trigger);
  return container?.isConnected ? container : trigger.ownerDocument.body;
};
// props 的纯引用统一从一次 toRefs 获取；context 直接展开 propRefs，避免字段写两遍。
const propRefs = toRefs(props);
const { tree, columnDrag, size, styles, classes } = propRefs;

// 可选深度监听：默认继续要求不可变更新，避免大数组上的全量遍历开销。
const dataSourceRevision = shallowRef(0);
const columnRevision = shallowRef(0);
watch(
  () => (props.deepWatchDataSource ? props.dataSource : undefined),
  () => {
    dataSourceRevision.value++;
  },
  { deep: true }
);
watch(
  () => (props.deepWatchColumns ? props.columns : undefined),
  () => {
    columnRevision.value++;
  },
  { deep: true }
);

const treeIndentSize = computed(() => {
  if (!tree.value) return undefined;
  const indentSize = tree.value.indentSize;
  return typeof indentSize === 'number' && Number.isFinite(indentSize) && indentSize >= 0
    ? indentSize
    : 16;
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
  // deepWatchDataSource 开启时，嵌套字段原地修改通过 revision 使快照失效。
  dataSourceRevision.value.toString();
  // TanStack 按 data 根引用缓存行模型：仅为需要跟踪 push/splice 的 Vue 响应式数组建立快照，
  // 普通数组直接复用父级引用，避免每次替换数据都额外执行 O(n) 拷贝。
  const source = props.dataSource;
  // 非数组输入（null / undefined / Set / 字符串等）统一回退为空数组，避免下游崩溃。
  if (!Array.isArray(source)) {
    if (source != null && import.meta.env?.DEV) {
      console.warn('[STable] `dataSource` 必须是数组，已回退为空数组。');
    }
    return [];
  }
  return isReactive(source) ? [...source] : source;
});

// 选中 / 展开状态通过顶层 v-model 管理；
// 分页状态统一走 pagination 配置对象单一入口（对齐 Ant Design Vue）。
// 依赖 table 的 hook 通过闭包惰性取实例；shallowRef 避免代理 TanStack 内部 atoms。
const tableInstance = shallowRef<Table<TableFeatures, TData>>();
const getTable = () => tableInstance.value;

// 归一化后的单元格框选配置（兼容布尔值、'single' 以及 rangeSelection 别名）。
const cellRangeSelection = computed(() =>
  resolveCellRangeSelection(props.rangeSelection, props.cellRangeSelection)
);

const context: STableSetupContext<TData> = {
  ...propRefs,
  cellRangeSelection,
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

// 数据模型状态：排序 / 过滤、编辑、导入、分页、选择、展开、分组、固定行。
const dataState = useDataState<TData>(context);
// 列模型状态：列拖拽、行拖拽句柄列、序号列、注入列与列归一化。
// 行拖拽通过闭包惰性读取行模型；`tableModel` 先声明后赋值，避免类型循环推断。
let tableModel!: ReturnType<typeof useTableModel<TData>>;
const columnState = useColumnState<TData>(context, dataState, {
  getRows: () => tableModel.rows.value,
  columnRevision,
});
// TanStack Table 实例与派生行模型。
tableModel = useTableModel<TData>(context, dataState, columnState);
// 单元格框选桥接。
const cellRangeState = useCellRangeBridge<TData>(context, dataState, tableModel, columnState);
// 视图运行时：虚拟化、滚动、触底检测与固定列阴影。
// 滚动容器 ref 必须留在组件顶层，模板字符串 ref 才能解析。
const scrollContainerRef = useTemplateRef<HTMLElement>('scrollContainerRef');
const scrollBottomSentinelRef = useTemplateRef<HTMLElement>('scrollBottomSentinelRef');
const view = useView<TData>(context, dataState, tableModel, cellRangeState, {
  scrollContainerRef,
  scrollBottomSentinelRef,
});
/** 滚动到目标行/列后聚焦对应单元格。 */
const focusCellElement = (rowIndex: number, columnIndex: number) => {
  const find = () =>
    scrollContainerRef.value?.querySelector<HTMLElement>(
      `:scope > table > tbody > tr > td[data-row-index="${rowIndex}"][data-col-index="${columnIndex}"][tabindex]`
    );
  const rendered = find();
  if (rendered) {
    rendered.focus();
    return;
  }
  const centerIndex = rowIndex - tableModel.topRows.value.length;
  if (
    centerIndex >= 0 &&
    centerIndex < tableModel.centerRows.value.length &&
    view.virtualEnabled.value
  )
    view.scrollToIndex(centerIndex);
  const columnId = tableModel.visibleColumnIds.value[columnIndex];
  if (columnId && view.renderedColumns.value.length) view.scrollToColumn(columnId);
  nextTick(() => find()?.focus());
};

/** 虚拟窗口边缘：滚动到目标行/列后重新聚焦对应单元格。 */
const navigateCell = (
  rowIndex: number,
  columnIndex: number,
  direction: 'up' | 'down' | 'left' | 'right'
): boolean => {
  const rows = tableModel.rows.value;
  const columns = tableModel.visibleColumnIds.value;
  const nextRow =
    direction === 'up' ? rowIndex - 1 : direction === 'down' ? rowIndex + 1 : rowIndex;
  const nextColumn =
    direction === 'left' ? columnIndex - 1 : direction === 'right' ? columnIndex + 1 : columnIndex;
  if (nextRow < 0 || nextRow >= rows.length || nextColumn < 0 || nextColumn >= columns.length) {
    return false;
  }
  focusCellElement(nextRow, nextColumn);
  return true;
};

/** Tab / Shift+Tab：按行优先顺序移动，跨行自动首尾衔接。 */
const navigateTab = (rowIndex: number, columnIndex: number, backwards: boolean): boolean => {
  const rowCount = tableModel.rows.value.length;
  const columnCount = tableModel.visibleColumnIds.value.length;
  if (rowCount === 0 || columnCount === 0) return false;
  const nextFlat = rowIndex * columnCount + columnIndex + (backwards ? -1 : 1);
  if (nextFlat < 0 || nextFlat >= rowCount * columnCount) return false;
  const nextRow = Math.floor(nextFlat / columnCount);
  const nextColumn = nextFlat % columnCount;
  if (context.cellRangeSelection.value) {
    cellRangeState.focusCell(nextRow, nextColumn);
  }
  focusCellElement(nextRow, nextColumn);
  return true;
};

const { currentPageData, footerScope, titleContent, footerContent } = useTableContent({
  context,
  dataState,
  tableModel,
});

const columnFooterGroups = computed(() => tableModel.table.getFooterGroups());
const hasColumnFooter = computed(() =>
  columnFooterGroups.value.some((group) =>
    group.headers.some(
      (header) => !header.isPlaceholder && header.column.columnDef.footer !== undefined
    )
  )
);

// 事件桥接与右键菜单。
const events = useEvents<TData>(context, dataState);
// 实例 API：defineExpose 的唯一出口。
const api = useApi<TData>({
  context,
  dataState,
  columnState,
  tableModel,
  cellRange: cellRangeState,
  view,
});
defineExpose(api);

// ── 模板绑定 ──
const {
  topPaginationPlacements,
  bottomPaginationPlacements,
  paginationState,
  handlePaginationChange,
  isRowSelected,
} = dataState;
const {
  isColumnResizing,
  headerGroups,
  rows,
  topRows,
  centerRows,
  bottomRows,
  visibleLeafColumns,
  visibleLeafColumnById,
  tableStyle,
  visibleColumnIds,
} = tableModel;
const {
  isColumnDragging,
  isRowDragging,
  cellRenderToken,
  rowDragTrigger,
  canDragRow,
  handleRowDragStart,
} = columnState;
const {
  focusFirstBodyCell,
  renderedColumns,
  virtualApi,
  editingApi,
  scrollToBottomEnabled,
  isScrollToBottom,
  hasFixedColumnLeftShadow,
  hasFixedColumnRightShadow,
  fixedColumnShadowStyles,
} = view;
const { handleCellRangeCopy, handleCellRangeCopyShortcut } = cellRangeState;
const {
  contextMenuOpen,
  contextMenuPosX,
  contextMenuPosY,
  contextRow,
  contextRowIndex,
  closeContextMenu,
  themeStyle,
  onRowContextMenu,
  onRowClick,
  onRowDoubleClick,
  onRowMouseenter,
  onRowMouseleave,
  onCellClick,
  onCellDoubleClick,
  onCellContextMenu,
  onCellMouseenter,
  onCellMouseleave,
  onCellKeydown,
} = events;

/** 横向虚拟化的 colgroup 只查询窗口列；完整 ID 索引已在列模型同一次遍历中建立。 */
const getVisibleColumnStyle = (columnId: string) => {
  const column = visibleLeafColumnById.value.get(columnId);
  return column?.hasExplicitWidth ? { width: `${column.size}px` } : undefined;
};

// ── 上下文注入（表头 / 表体 / 呈现层共享契约集中在此）──
useTableProvide<TData>({
  context,
  emit,
  dataState,
  columnState,
  tableModel,
  cellRangeState,
  resolvePopupContainer,
});

provide(LocaleContextKey, {
  locale: resolvedLocale,
});
</script>
