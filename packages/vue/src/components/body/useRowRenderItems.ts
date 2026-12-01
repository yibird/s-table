import { computed, type CSSProperties } from 'vue';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import type { STableEditingState } from '../../types';
import { decodeRowKey } from '../../utils';
import { splitTableAttrs, type SplitTableAttrs } from '../../utils/mergeTableAttrs';
import type { BodyEditingApi, BodyVirtualApi } from '../../types';

// 行状态位掩码：一次计算选中 / 展开 / 拖拽 / 分组状态供模板复用。
export const ROW_FLAG_SELECTED = 1;
export const ROW_FLAG_EXPANDED = 1 << 1;
export const ROW_FLAG_DRAG_SOURCE = 1 << 2;
export const ROW_FLAG_DRAG_TARGET = 1 << 3;
export const ROW_FLAG_GROUPED = 1 << 4;

/** 统一渲染项（虚拟/非虚拟模式） */
export type RenderItem<TData extends RowData> = {
  /** v-for key；virtual-core 的 Key 联合含 bigint，这里统一收敛为字符串（getItemKey 返回 row.id）。 */
  key: string;
  row: Row<TableFeatures, TData>;
  index: number;
  ref: ((el: unknown) => void) | undefined;
  expandedRef: ((el: unknown) => void) | undefined;
  dataIndex?: number;
  publicRowKey: string | number;
  /** 行状态位掩码（选中/展开/拖拽/分组），供 class 与展开内容复用。 */
  flags: number;
  /** 框选渲染键，仅边界或覆盖列变化的行会更新。 */
  rangeMemoKey: string;
  /** 只有当前编辑行持有编辑快照，其他行保持 null。 */
  editMemoKey: STableEditingState | null;
  /** 基础 class（.s-table-row）、行状态与用户 rowClassName 的合成结果。 */
  rowClasses: string;
  rowClass?: string;
  rowStyle?: CSSProperties;
  /** customRow 拆分后的 class / style / 其余属性。 */
  rowAttrs?: SplitTableAttrs;
  pinnedPosition?: 'top' | 'bottom';
  pinnedStyle?: CSSProperties;
  section: 'top' | 'center' | 'bottom';
  sectionIndex: number;
};

/** 渲染项需要的 props 面（直接传 reactive props，保持依赖追踪）。 */
export type RowRenderItemsProps<TData extends RowData> = {
  topRows?: Row<TableFeatures, TData>[];
  centerRows?: Row<TableFeatures, TData>[];
  bottomRows?: Row<TableFeatures, TData>[];
  virtualApi?: BodyVirtualApi;
  editingApi?: BodyEditingApi;
  rowClassName?: string | ((record: TData, rowIndex: number) => string | undefined);
  rowStyle?: CSSProperties | ((record: TData, rowIndex: number) => CSSProperties | undefined);
  customRow?: (record: TData, rowIndex: number) => Record<string, unknown> | undefined;
  isRowSelected?: (row: Row<TableFeatures, TData>) => boolean;
  rowDragTrigger?: 'handle' | 'row';
  canRowDrag?: (rowIndex: number) => boolean;
};

type UseRowRenderItemsOptions<TData extends RowData> = {
  props: RowRenderItemsProps<TData>;
  getDragRowFromIndex: () => number;
  getDragRowOverIndex: () => number;
  /** 当前投放位置（before / after / inside），仅拖拽目标行消费。 */
  getDropPosition: () => 'before' | 'after' | 'inside';
  /** 多选拖拽时的整块行 id；为空集合时回退到单项索引判断。 */
  getDragSourceRowIds?: () => ReadonlySet<string> | undefined;
  getPinnedStyle: (
    rowId: string,
    pinned: 'top' | 'bottom' | undefined
  ) => CSSProperties | undefined;
  getRowRangeMemoKey: (rowIndex: number, rowId?: string) => string;
  mainElementRef: (el: unknown) => void;
  getExpandedElementRef: (row: Row<TableFeatures, TData>) => (el: unknown) => void;
};

/** 行展示回调在 computed 内求值，持续追踪稳定回调读取的响应式依赖。 */
export const useRowRenderItems = <TData extends RowData>({
  props,
  getDragRowFromIndex,
  getDragRowOverIndex,
  getDropPosition,
  getDragSourceRowIds,
  getPinnedStyle,
  getRowRangeMemoKey,
  mainElementRef,
  getExpandedElementRef,
}: UseRowRenderItemsOptions<TData>) => {
  /** 汇总影响行渲染的状态为单个位掩码。 */
  const getRowStateFlags = (row: Row<TableFeatures, TData>, index: number): number => {
    let flags = 0;
    if (props.isRowSelected?.(row) ?? row.getIsSelected()) flags |= ROW_FLAG_SELECTED;
    if (row.getIsExpanded()) flags |= ROW_FLAG_EXPANDED;
    const dragSourceIds = getDragSourceRowIds?.();
    const dragFromIndex = getDragRowFromIndex();
    const isDragSource =
      dragSourceIds && dragSourceIds.size > 0
        ? dragSourceIds.has(row.id)
        : dragFromIndex >= 0 && index === dragFromIndex;
    if (isDragSource) flags |= ROW_FLAG_DRAG_SOURCE;
    // 拖拽块内部成员不显示投放目标，否则多选拖拽时整块会被误标成落点。
    const dragOverIndex = getDragRowOverIndex();
    if (!isDragSource && dragOverIndex >= 0 && index === dragOverIndex) {
      flags |= ROW_FLAG_DRAG_TARGET;
    }
    if (row.getIsGrouped()) flags |= ROW_FLAG_GROUPED;
    return flags;
  };

  const getRowEditingMemoKey = (rowKey: string | number): STableEditingState | null => {
    const editing = props.editingApi?.state;
    return editing?.rowKey === rowKey ? editing : null;
  };

  const resolveRowClass = (record: TData, index: number) =>
    typeof props.rowClassName === 'function'
      ? props.rowClassName(record, index)
      : props.rowClassName;
  const resolveRowStyle = (record: TData, index: number) =>
    typeof props.rowStyle === 'function' ? props.rowStyle(record, index) : props.rowStyle;

  /**
   * 行 class 在渲染项构建时一次合成，模板不再逐行求值布尔对象。
   * 拖拽落点只在目标行读取位置状态，其余行保持稳定字符串。
   */
  const buildRowClasses = (
    flags: number,
    index: number,
    rowClass: string | undefined,
    pinnedPosition: RenderItem<TData>['pinnedPosition']
  ): string => {
    const classes = ['s-table-row'];
    if (rowClass) classes.push(rowClass);
    if (flags & ROW_FLAG_SELECTED) classes.push('s-table-row-selected');
    if (flags & ROW_FLAG_EXPANDED) classes.push('s-table-row-expanded');
    if (flags & ROW_FLAG_GROUPED) classes.push('s-table-row-grouped');
    if (pinnedPosition) {
      classes.push('s-table-row-pinned', `s-table-row-pinned-${pinnedPosition}`);
    }
    if (flags & ROW_FLAG_DRAG_SOURCE) classes.push('s-table-row-drag-source');
    if (flags & ROW_FLAG_DRAG_TARGET) {
      classes.push('s-table-row-drag-over', `s-table-row-drag-over-${getDropPosition()}`);
    }
    if (props.rowDragTrigger === 'row' && props.canRowDrag?.(index) === false) {
      classes.push('s-table-row-drag-disabled');
    }
    return classes.join(' ');
  };

  /** 构建行的渲染项。 */
  const createRenderItem = (
    row: Row<TableFeatures, TData>,
    index: number,
    key: RenderItem<TData>['key'],
    ref: RenderItem<TData>['ref'],
    expandedRef: RenderItem<TData>['expandedRef'],
    dataIndex: number | undefined,
    pinnedPosition: 'top' | 'bottom' | undefined,
    section: RenderItem<TData>['section'],
    sectionIndex: number
  ): RenderItem<TData> => {
    const publicRowKey = decodeRowKey(row.id);
    const flags = getRowStateFlags(row, index);
    const rowClass = resolveRowClass(row.original, index);
    return {
      key,
      row,
      index,
      ref,
      expandedRef,
      dataIndex,
      publicRowKey,
      flags,
      rangeMemoKey: getRowRangeMemoKey(index, row.id),
      editMemoKey: getRowEditingMemoKey(publicRowKey),
      rowClasses: buildRowClasses(flags, index, rowClass, pinnedPosition),
      rowClass,
      rowStyle: resolveRowStyle(row.original, index),
      rowAttrs: splitTableAttrs(props.customRow?.(row.original, index)),
      pinnedPosition,
      pinnedStyle: getPinnedStyle(row.id, pinnedPosition),
      section,
      sectionIndex,
    };
  };

  const renderItems = computed<RenderItem<TData>[]>(() => {
    const items: RenderItem<TData>[] = [];
    const topCount = props.topRows?.length ?? 0;
    const centerCount = props.centerRows?.length ?? 0;
    for (let index = 0; index < topCount; index++) {
      const row = props.topRows?.[index];
      if (!row) continue;
      items.push(
        createRenderItem(
          row,
          index,
          `top:${row.id}`,
          undefined,
          undefined,
          undefined,
          'top',
          'top',
          index
        )
      );
    }
    if (props.virtualApi?.enabled) {
      for (const vItem of props.virtualApi.items ?? []) {
        const row = props.centerRows?.[vItem.index];
        // 数据骤减时 virtualizer 可能在同一轮更新里短暂保留旧索引；跳过越界项，
        // 避免模板对 undefined Row 调用选择、展开和单元格 API。
        if (!row) continue;
        items.push(
          createRenderItem(
            row,
            topCount + vItem.index,
            String(vItem.key),
            mainElementRef,
            getExpandedElementRef(row),
            vItem.index,
            undefined,
            'center',
            items.length - topCount
          )
        );
      }
    } else {
      for (let index = 0; index < centerCount; index++) {
        const row = props.centerRows?.[index];
        if (!row) continue;
        items.push(
          createRenderItem(
            row,
            topCount + index,
            row.id,
            undefined,
            undefined,
            index,
            undefined,
            'center',
            index
          )
        );
      }
    }
    const bottomCount = props.bottomRows?.length ?? 0;
    for (let index = 0; index < bottomCount; index++) {
      const row = props.bottomRows?.[index];
      if (!row) continue;
      items.push(
        createRenderItem(
          row,
          topCount + centerCount + index,
          `bottom:${row.id}`,
          undefined,
          undefined,
          undefined,
          'bottom',
          'bottom',
          index
        )
      );
    }
    return items;
  });

  return { renderItems };
};
