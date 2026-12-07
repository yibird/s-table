import type { RowData, Table, TableFeatures } from '@tanstack/table-core';
import type {
  STableCsvOptions,
  STableExcelOptions,
  STableExportColumn,
  STableExportOptions,
  STableExportSource,
  STablePinnedRowKeys,
  STableRowKey,
  STableSelectionIntent,
} from '@zchengfeng/s-table-core';
import type {
  STableCellRange,
  STableCopyOptions,
  STableEditPatch,
  STableEditingState,
  STableFilterValue,
  STableSortItem,
} from './features';

// 表格实例
export interface STableInstance<TData extends RowData = RowData> {
  /**
   * @desc 获取底层 TanStack Table 稳定版实例，供高级能力直接复用官方 API。
   */
  getTanStackTable(): Table<TableFeatures, TData>;
  // ============ 选择方法 ============
  /**
   * @desc 获取当前可解析的选中行。intent `all` 模式只物化当前已加载行（不含 excluded / disabled）。
   */
  getSelectedRows(): TData[];
  /**
   * @desc 获取选中键快照。intent `all` 模式返回空数组，请改用 `getSelectionIntent()`。
   */
  getSelectedRowKeys(): STableRowKey[];
  /** 获取当前选择意图；key 模式返回 include 意图。 */
  getSelectionIntent(): STableSelectionIntent;
  /** 设置选择意图；intent 模式或传入 selectionIntent 后可用。 */
  setSelectionIntent(intent: STableSelectionIntent): void;
  /**
   * @desc 全选
   */
  selectAll(): void;
  /**
   * @desc 清除所有选中行
   */
  clearSelection(): void;
  /**
   * @desc 按公开行键切换某行选中状态；传入 `selected` 可显式指定选中或取消。
   */
  toggleRowSelection(rowKey: STableRowKey, selected?: boolean): void;

  // ============ 排序/过滤/搜索 ============
  /** 清除指定列的排序；不传 columnId 时清除全部排序。 */
  clearSort(columnId?: string): void;
  /** 重置排序为 `defaultSorting` / 列 `defaultSortOrder`。 */
  resetSort(): void;
  /** 获取完整有序排序状态。 */
  getSorting(): STableSortItem[];
  /** 设置完整有序排序状态。 */
  setSorting(sorting: STableSortItem[]): void;
  /** 按列切换排序方向；`multi` 为 true 时追加多列排序。 */
  toggleSort(columnId: string, multi?: boolean): void;
  /** 设置指定列的过滤值（同步触发 `filterChange`）。 */
  setFilter(columnId: string, values: STableFilterValue[]): void;
  /** 设置指定列的搜索词（同步触发 `filterChange`）。 */
  setSearch(columnId: string, value: string): void;
  /** 获取当前过滤条件快照（列为空时不包含该键）。 */
  getFilters(): Record<string, STableFilterValue[]>;
  /** 获取当前搜索词快照（空搜索词不包含该键）。 */
  getSearches(): Record<string, string>;
  /** 清除指定列的筛选；不传 columnId 时清除全部非受控列筛选。 */
  clearFilter(columnId?: string): void;
  /** 重置筛选为各列 `defaultFilteredValues`。 */
  resetFilter(): void;
  /** 清除指定列的搜索词；不传 columnId 时清除全部搜索。 */
  clearSearch(columnId?: string): void;
  /** 重置搜索（搜索没有默认值，等同于清空全部搜索）。 */
  resetSearch(): void;

  // ============ 编辑方法 ============
  getEditing(): STableEditingState | null;
  startCellEdit(rowKey: STableRowKey, columnId: string): boolean;
  startRowEdit(rowKey: STableRowKey): boolean;
  setEditValue(columnId: string, value: unknown): void;
  commitEdit(): Promise<boolean>;
  cancelEdit(): void;
  /** 获取 `updateMode: 'patch'` 下尚未写回 `dataSource` 的全部脏行补丁快照。 */
  getDirtyChanges(): STableEditPatch<TData>[];
  /** 清理指定行（或全部）脏单元格补丁与脏标记，恢复原始数据源展示。 */
  clearDirtyChanges(rowKeys?: STableRowKey[]): void;
  /** O(1) 命令式批量更新单元格展示值（不重建 coreRowModel），返回生效行数。 */
  applyCellPatches(
    patches: ReadonlyArray<{ rowKey: STableRowKey; values: Record<string, unknown> }>
  ): number;
  /** 复制当前框选范围。监听器拒绝或没有范围时返回空串。 */
  copyCellRange(options?: STableCopyOptions): Promise<string>;
  /** 将 TSV 文本（或系统剪贴板/同表最近一次复制内容）粘贴到当前框选区域或焦点单元格，返回生效行数。 */
  pasteCellRange(text?: string): Promise<number>;

  // ============ 数据快照 ============
  /** 获取过滤、排序后且分页前的全部数据快照（手动分页时返回 dataSource）。 */
  getAllData(): TData[];
  /** 获取当前页数据快照（手动分页时返回 dataSource）。 */
  getCurrentPageData(): TData[];
  /** 按公开行键查找原始记录；不存在时返回 undefined。 */
  getRowByKey(rowKey: STableRowKey): TData | undefined;

  // ============ 分页方法 ============
  /** 获取当前分页快照；未启用分页时返回禁用态默认值。 */
  getPagination(): {
    current: number;
    pageSize: number;
    total: number;
    pageCount: number;
    enabled: boolean;
  };
  /** 跳转到指定页码（越界时收敛到有效范围）。 */
  goToPage(page: number): void;
  /** 修改每页条数并自动修正越界页码。 */
  setPageSize(pageSize: number): void;

  // ============ 导出方法 ============
  /** 导出 CSV 文本；`download: true` 时同时触发下载。 */
  exportCsv(options?: STableCsvOptions<TData>): string;
  /** 异步分块导出 CSV；默认触发下载。 */
  exportCsvAsync(options?: STableCsvOptions<TData>): Promise<Blob>;
  /** 导出 Excel；需传入或全局注册适配器。 */
  exportExcel(options?: STableExcelOptions<TData>): Promise<Blob | Uint8Array | ArrayBuffer>;
  /** 获取本次导出将使用的列。 */
  getExportColumns(
    options?: Pick<STableExportOptions<TData>, 'columns'>
  ): STableExportColumn<TData>[];
  /** 获取指定来源的导出行。 */
  getExportRows(source?: STableExportSource | readonly TData[]): TData[];

  // ============ 展开方法 ============
  /**
   * @desc 获取当前展开行键值集合
   */
  getExpandedRowKeys(): STableRowKey[];
  /**
   * @desc 切换某行的展开/收起状态
   */
  toggleExpand(rowKey: STableRowKey): void;
  /**
   * @desc 展开指定行
   */
  expandRow(rowKey: STableRowKey): void;
  /**
   * @desc 收起指定行
   */
  collapseRow(rowKey: STableRowKey): void;
  /**
   * @desc 展开所有行
   */
  expandAll(): void;
  /**
   * @desc 收起所有行
   */
  collapseAll(): void;

  // ============ 分组方法 ============
  /** 获取当前分组列 ID 快照。 */
  getGroupBy(): string[];
  /** 设置分组列 ID；数组顺序即分组层级。 */
  setGroupBy(groupBy: string[]): void;
  /** 展开全部分组。 */
  expandAllGroups(): void;
  /** 折叠全部分组。 */
  collapseAllGroups(): void;
  /** 按 TanStack 分组行 ID 切换展开状态。 */
  toggleGroup(groupRowId: string): void;

  // ============ 行固定方法 ============
  /** 固定到顶部/底部，或传 false 取消固定。行不存在时返回 false。 */
  pinRow(rowKey: STableRowKey, position: 'top' | 'bottom' | false): boolean;
  /** 获取当前固定行键值快照。 */
  getPinnedRowKeys(): Required<STablePinnedRowKeys>;

  // ============ 滚动方法 ============
  /**
   * @desc 滚动到某行
   * @returns 找到目标行并发起滚动时返回 true，否则返回 false。
   */
  scrollToRow(rowKey: STableRowKey): boolean;
  /**
   * @desc 滚动到顶部
   */
  scrollToTop(): void;
  /**
   * @desc 滚动到底部
   */
  scrollToBottom(): void;
  /** 横向滚动到指定列；列不存在时返回 false。 */
  scrollToColumn(columnId: string): boolean;
  /** 获取当前滚动位置快照。 */
  getScrollPosition(): { left: number; top: number };
  /** 同时设置横纵滚动位置。 */
  scrollTo(position: { left?: number; top?: number; behavior?: ScrollBehavior }): void;

  // ============ 框选方法 ============
  /**
   * @desc 获取当前框选范围
   */
  getCellRange(): STableCellRange | null;
  /** 获取全部框选区间快照。 */
  getCellRanges(): STableCellRange[];
  /** 设置区间；mode 为 replace / include / exclude。 */
  setCellRange(
    range: STableCellRange | null,
    options?: { mode?: 'replace' | 'include' | 'exclude' }
  ): boolean;
  /** 追加或排除一个区间。 */
  addCellRange(range: STableCellRange, options?: { mode?: 'include' | 'exclude' }): boolean;
  /** 聚焦单个单元格。 */
  focusCell(rowIndex: number, columnIndex: number): boolean;
  /**
   * @desc 清除全部框选范围，或按下标清除单个区间。
   */
  clearCellRange(index?: number): void;

  // ============ 列顺序方法 ============
  /**
   * @desc 获取当前用户叶子列 ID 顺序快照。
   * 注入的拖拽、选择、展开和序号列由组件固定管理，不包含在该 API 中。
   */
  getColumnOrder(): string[];
  /**
   * @desc 设置用户叶子列顺序；无效 ID 会被剔除，缺失 ID 按列定义声明顺序补入末尾。
   */
  setColumnOrder(nextOrder: string[]): void;
  /**
   * @desc 重置列顺序为列定义的声明顺序。
   */
  resetColumnOrder(): void;
  /**
   * @desc 按列 ID 交换两列位置；任一 ID 不存在时不做任何操作。
   */
  swapColumns(columnIdA: string, columnIdB: string): void;
  /**
   * @desc 将指定列移动到目标列 ID 的位置。
   */
  moveColumn(columnId: string, targetColumnId: string): void;
  /**
   * @desc 按叶子列索引移动列；越界索引不做任何操作。
   */
  moveColumnByIndex(fromIndex: number, toIndex: number): void;

  // ============ 列宽方法 ============
  /** 获取用户调整过的列宽快照（仅包含存在于 sizing 状态中的列）。 */
  getColumnSizing(): Record<string, number>;
  /** 获取指定列的当前宽度（含显式宽度与默认宽度）；列不存在时返回 undefined。 */
  getColumnSize(columnId: string): number | undefined;
  /** 设置指定列宽度；宽度会收敛到列定义的 minSize / maxSize。 */
  setColumnSize(columnId: string, width: number): boolean;
  /** 清除用户调整过的列宽，恢复列定义的 width / 默认值。 */
  resetColumnSizing(): void;
}
