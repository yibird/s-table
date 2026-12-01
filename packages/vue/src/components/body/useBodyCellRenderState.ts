import type { Cell, RowData, TableFeatures } from '@tanstack/vue-table';
import type { BodyEditingApi } from '../../types';
import type { STableEditingState } from '../../types';
import { createCellRenderCache } from './cellRenderCache';
import type { RenderItem } from './useRowRenderItems';

type CellRenderStateProps = {
  cellRenderToken: ReadonlyMap<string, readonly unknown[]>;
  dataSourceToken: readonly unknown[];
  visibleColumnIds: string[];
  ignoreCellKey?: boolean;
  editingApi?: BodyEditingApi;
};

/** 单元格渲染器选择：聚合列优先，占位列跳过，其余走列定义的 cell。 */
const getCellRenderer = <TData extends RowData>(cell: Cell<TableFeatures, TData>) => {
  const columnDef = cell.column.columnDef;
  if (cell.getIsAggregated?.()) return columnDef.aggregatedCell ?? columnDef.cell;
  if (cell.getIsPlaceholder?.()) return undefined;
  return columnDef.cell;
};

/**
 * 单元格 → 稳定渲染状态 / 编辑态判定。
 *
 * 渲染状态按 record + row id + column id 缓存，虚拟滚动或行选择变化时命中缓存，
 * 避免重复构造 TanStack cell context。
 */
export const useBodyCellRenderState = <TData extends RowData>(options: {
  getProps: () => CellRenderStateProps;
}) => {
  const resolveCellRenderState = createCellRenderCache<TData>({
    ignoreCellKey: () => options.getProps().ignoreCellKey === true,
  });

  const getCellRenderState = (cell: Cell<TableFeatures, TData>, item: RenderItem<TData>) => {
    const props = options.getProps();
    return resolveCellRenderState(cell, {
      render: getCellRenderer(cell),
      columnToken: props.cellRenderToken.get(cell.column.id),
      columnSetToken: props.visibleColumnIds,
      dataSourceToken: props.dataSourceToken,
      rowIndex: item.index,
    });
  };

  const isCellEditing = (editing: STableEditingState | null, columnId: string): boolean =>
    Boolean(
      editing &&
      (editing.mode === 'row' || editing.columnId === columnId) &&
      columnId in editing.values
    );

  return { getCellRenderState, isCellEditing };
};
