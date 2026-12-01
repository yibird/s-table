import { computed } from 'vue';
import type { HeaderGroup, RowData, TableFeatures } from '@tanstack/vue-table';
import type { STableRenderedColumn } from '../../types';

export interface HeaderRenderCell<TData extends RowData = RowData> {
  type: 'header';
  key: string;
  header: HeaderGroup<TableFeatures, TData>['headers'][number];
  colSpan: number;
  rowSpan: number;
  showResizer: boolean;
  /** 该行渲染窗口内的最后一个真实表头单元格（横向虚拟化时用于隐藏右边界线）。 */
  isLastColumn: boolean;
}

export interface HeaderSpacerCell {
  type: 'spacer';
  key: string;
  colSpan: number;
  width: number;
}

export type HeaderRenderRow<TData extends RowData = RowData> = Array<
  HeaderRenderCell<TData> | HeaderSpacerCell
>;

/** 标记一行渲染结果中最后一个真实表头，供 CSS 隐藏右边界分割线。 */
const markLastHeader = <TData extends RowData>(cells: HeaderRenderRow<TData>): void => {
  for (let index = cells.length - 1; index >= 0; index--) {
    const cell = cells[index]!;
    if (cell.type === 'header') {
      cell.isLastColumn = true;
      return;
    }
  }
};

/**
 * 分组表头 → 叶子列投影与等深表头 colSpan/rowSpan 计算。
 *
 * 只随 headerGroups / 横向渲染窗口变化；行数据或选中状态变化不会触发重算。
 */
export const useHeaderRenderRows = <TData extends RowData>(options: {
  headerGroups: () => HeaderGroup<TableFeatures, TData>[];
  renderedColumns: () => STableRenderedColumn[];
}) => {
  const { headerGroups, renderedColumns } = options;

  const lastVisibleLeafId = computed(
    () => headerGroups()[0]?.headers[0]?.table.getVisibleLeafColumns().at(-1)?.id
  );

  /**
   * 分组表头到叶子列的投影只随 headerGroups 变化；横向滚动仅改变渲染窗口，
   * 不应为每一帧重复遍历完整表头树。
   */
  const headersByLeafId = computed(() => {
    const result: Array<Map<string, HeaderRenderCell<TData>['header']>> = [];
    for (const group of headerGroups()) {
      const map = new Map<string, HeaderRenderCell<TData>['header']>();
      for (const header of group.headers) {
        for (const leaf of header.column.getLeafColumns()) map.set(leaf.id, header);
        if (header.column.columns.length === 0) map.set(header.column.id, header);
      }
      result.push(map);
    }
    return result;
  });

  /**
   * 计算每个表头行的渲染单元格。rowSpan 为 0 表示该 header 已被上方 placeholder
   * 覆盖；保留 rowSpan 大于 0 的 placeholder，HeaderCell 会用其叶子列内容渲染。
   */
  const renderRows = computed<HeaderRenderRow<TData>[]>(() => {
    const groups = headerGroups();
    const visibleWindow = renderedColumns();
    const rows: HeaderRenderRow<TData>[] = [];
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const group = groups[groupIndex]!;
      if (visibleWindow.length > 0) {
        const headerByLeafId = headersByLeafId.value[groupIndex]!;
        const virtualCells: HeaderRenderRow<TData> = [];
        for (const entry of visibleWindow) {
          if (entry.type === 'spacer') {
            virtualCells.push({
              type: 'spacer',
              key: `${group.id}:${entry.id}`,
              colSpan: entry.colSpan,
              width: entry.width,
            });
            continue;
          }
          const header = headerByLeafId.get(entry.id);
          if (!header || header.rowSpan <= 0) continue;
          const previous = virtualCells.at(-1);
          if (previous?.type === 'header' && previous.header.id === header.id) {
            previous.colSpan += 1;
            continue;
          }
          virtualCells.push({
            type: 'header',
            key: `${group.id}:${header.id}:${entry.id}`,
            header,
            colSpan: 1,
            rowSpan: header.rowSpan,
            showResizer:
              header.column.columns.length === 0 &&
              header.column.getCanResize() &&
              header.column.id !== lastVisibleLeafId.value,
            isLastColumn: false,
          });
        }
        markLastHeader(virtualCells);
        rows.push(virtualCells);
        continue;
      }
      const cells: HeaderRenderRow<TData> = [];
      for (const header of group.headers) {
        if (header.rowSpan <= 0) continue;
        cells.push({
          type: 'header',
          key: header.id,
          header,
          colSpan: header.colSpan,
          rowSpan: header.rowSpan,
          showResizer:
            header.column.columns.length === 0 &&
            header.column.getCanResize() &&
            header.column.id !== lastVisibleLeafId.value,
          isLastColumn: false,
        });
      }
      markLastHeader(cells);
      rows.push(cells);
    }
    return rows;
  });

  return { renderRows };
};
