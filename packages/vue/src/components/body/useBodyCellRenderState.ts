import type { Cell, RowData, TableFeatures } from '@tanstack/vue-table';
import type { BodyEditingApi, BodyEditingTarget } from '../../types';
import { createCellRenderCache } from './cellRenderCache';
import type { RenderItem } from './useRowRenderItems';

type CellRenderStateProps<TData extends RowData = RowData> = {
  cellRenderToken: ReadonlyMap<string, readonly unknown[]>;
  dataSourceToken: readonly unknown[];
  visibleColumnIds: string[];
  ignoreCellKey?: boolean;
  editingApi?: BodyEditingApi<TData>;
};

/** 单元格渲染器选择：聚合列优先，占位列跳过，其余走列定义的 cell。 */
const getCellRenderer = <TData extends RowData>(cell: Cell<TableFeatures, TData>) => {
  const columnDef = cell.column.columnDef;
  if (cell.getIsAggregated?.()) return columnDef.aggregatedCell ?? columnDef.cell;
  if (cell.getIsPlaceholder?.()) return undefined;
  return columnDef.cell;
};

/** 为命中 O(1) 脏补丁的行构造轻量覆盖上下文，让自定义 cell 渲染器立即可见最新值。 */
const createPatchedCellContext = <TData extends RowData>(
  cell: Cell<TableFeatures, TData>,
  editingApi: BodyEditingApi<TData>
): object => {
  const base = cell.getContext();
  const rowId = cell.row.id;
  const columnId = cell.column.id;
  const patchedRecord = editingApi.resolvePatchedRecord(rowId, cell.row.original);
  const patchedRow = Object.create(cell.row);
  Object.defineProperties(patchedRow, {
    original: { value: patchedRecord, enumerable: true },
    getValue: {
      value: (id: string) => editingApi.getCellValue(rowId, id, () => cell.row.getValue(id)),
    },
  });
  const readValue = () => editingApi.getCellValue(rowId, columnId, () => cell.getValue());
  return {
    ...base,
    row: patchedRow,
    getValue: readValue,
    renderValue: readValue,
  };
};

/**
 * 单元格 → 稳定渲染状态 / 编辑态判定。
 *
 * 渲染状态按 record + row id + column id + rowRevision 缓存，虚拟滚动、击键编辑或
 * 行选择变化时命中缓存，避免重复构造 TanStack cell context。
 */
export const useBodyCellRenderState = <TData extends RowData>(options: {
  getProps: () => CellRenderStateProps<TData>;
}) => {
  const resolveCellRenderState = createCellRenderCache<TData>({
    ignoreCellKey: () => options.getProps().ignoreCellKey === true,
  });

  const getCellRenderState = (cell: Cell<TableFeatures, TData>, item: RenderItem<TData>) => {
    const props = options.getProps();
    const editingApi = props.editingApi;
    const rowRevision = editingApi ? editingApi.getRowPatchRevision(cell.row.id) : 0;
    return resolveCellRenderState(cell, {
      render: getCellRenderer(cell),
      columnToken: props.cellRenderToken.get(cell.column.id),
      columnSetToken: props.visibleColumnIds,
      dataSourceToken: props.dataSourceToken,
      rowIndex: item.index,
      rowRevision,
      createContext:
        rowRevision > 0 && editingApi
          ? () => createPatchedCellContext(cell, editingApi)
          : undefined,
    });
  };

  const isCellEditing = (target: BodyEditingTarget | null, columnId: string): boolean =>
    Boolean(
      target &&
      (target.mode === 'row' || target.columnId === columnId) &&
      target.columnIds.has(columnId)
    );

  return { getCellRenderState, isCellEditing };
};
