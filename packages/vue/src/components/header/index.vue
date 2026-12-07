<template>
  <thead
    ref="theadRef"
    :role="virtualY ? 'rowgroup' : undefined"
    :class="['s-table-header', presentation.classes?.header]"
    :style="presentation.styles?.header"
    @pointerdown.capture="rememberDragOrigin"
    @mousedown.capture="handleMouseDown"
    @pointerup.capture="clearDragOrigin"
    @mouseup.capture="clearDragOrigin"
    @pointercancel.capture="clearDragOrigin"
    @dragstart.capture="handleNativeDragStart"
    @dragend="clearDragOrigin"
  >
    <tr v-for="(row, rowIndex) in renderRows" :key="rowIndex" :role="virtualY ? 'row' : undefined">
      <template v-for="cell in row" :key="cell.key">
        <th
          v-if="cell.type === 'spacer'"
          class="s-table-cell s-table-column-virtual-spacer"
          :colspan="cell.colSpan"
          :style="{ width: `${cell.width}px`, padding: 0, border: 0 }"
          aria-hidden="true"
        />
        <HeaderCell
          v-else
          :header="cell.header"
          :col-span="cell.colSpan"
          :row-span="cell.rowSpan"
          :fixed-class-name="getFixedClassName(cell.header.column.id)"
          :fixed-style="getFixedStyle(cell.header.column.id)"
          :show-resizer="cell.showResizer"
          :is-last-column="cell.isLastColumn"
          :user-column-index="getUserColumnIndex(cell.header.column.id)"
          :virtual-y="virtualY"
          @column-drag-start="handleCellDragStart"
          @column-drag-over="handleCellDragOver"
          @column-drag-end="ctx.onColumnDragEnd?.()"
          @column-drop="handleColumnDrop"
        >
          <template v-if="$slots.filterPanel" #filterPanel="scope">
            <slot name="filterPanel" v-bind="scope" />
          </template>
        </HeaderCell>
      </template>
    </tr>
  </thead>
</template>

<script lang="ts" setup generic="TData extends RowData = RowData">
import { proxyRefs, useTemplateRef } from 'vue';
import type { HeaderGroup, RowData, TableFeatures } from '@tanstack/vue-table';
import { injectTableHeaderContext, injectTablePresentationContext } from '../../context/table';
import { createFixedColumnStyleAccessors } from '../../utils/columnMetrics';
import HeaderCell from './HeaderCell.vue';
import { useHeaderRenderRows } from './useHeaderRenderRows';
import { useColumnDragInteraction } from './useColumnDragInteraction';
import type { STableSlots } from '../../types';
import type { STableRenderedColumn } from '../../types';

const props = withDefaults(
  defineProps<{
    headerGroups?: HeaderGroup<TableFeatures, TData>[];
    renderedColumns?: STableRenderedColumn[];
    /** 纵向虚拟化激活标记：用于在 CSS Grid 布局下显式保留表头无障碍 role。 */
    virtualY?: boolean;
  }>(),
  {
    headerGroups: () => [],
    renderedColumns: () => [],
    virtualY: false,
  }
);
defineSlots<Pick<STableSlots<TData>, 'filterPanel'>>();

// 仅解包顶层 Ref，避免 header/column 实例被 Vue 深层代理。
const presentationContext = injectTablePresentationContext<TData>();
const presentation = proxyRefs(presentationContext);
const ctx = proxyRefs(injectTableHeaderContext());

const theadRef = useTemplateRef<HTMLTableSectionElement>('theadRef');

/** 列拖拽交互（FLIP / 原生 DnD / 鼠标桥接 / 索引映射）由独立 hook 承担。 */
const {
  getUserColumnIndex,
  handleCellDragStart,
  handleCellDragOver,
  handleColumnDrop,
  handleMouseDown,
  rememberDragOrigin,
  clearDragOrigin,
  handleNativeDragStart,
} = useColumnDragInteraction<TData>({
  theadRef,
  presentation: presentationContext,
  ctx,
});

const { getFixedClassName, getFixedStyle } = createFixedColumnStyleAccessors(
  presentationContext.fixedColumnStyles,
  'header'
);

/** 表头行投影（分组表头 / 横向虚拟窗口）由独立 hook 计算。 */
const { renderRows } = useHeaderRenderRows<TData>({
  headerGroups: () => props.headerGroups,
  renderedColumns: () => props.renderedColumns,
});
</script>
