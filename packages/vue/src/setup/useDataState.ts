import { computed } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import {
  useCellPatchStore,
  useEditing,
  useExpandable,
  useGrouping,
  usePagination,
  useRowPinning,
  useRowSelection,
  useSortFilter,
} from '../hooks';
import type { STableSetupContext } from './types';

/**
 * 数据模型状态：排序 / 过滤、编辑与 O(1) 脏补丁、分页、行选择、展开、分组与固定行。
 */
export const useDataState = <TData extends RowData>(context: STableSetupContext<TData>) => {
  const {
    columns,
    tree,
    expandable,
    dataSource,
    rowKey,
    sorting,
    defaultSorting,
    multiSort,
    editConfig,
    editing,
    defaultEditing,
    pagination,
    paginationPlacement,
    rowSelection,
    selectedRowKeys,
    defaultSelectedRowKeys,
    selectionIntent,
    defaultSelectionIntent,
    expandedRowKeys,
    defaultExpandedRowKeys,
    groupBy,
    defaultGroupBy,
    pinnedRowKeys,
    defaultPinnedRowKeys,
    resolvedLocale,
    tableInstance,
    getTable,
    emit,
  } = context;

  const sortFilter = useSortFilter<TData>({
    columns,
    sorting,
    defaultSorting,
    multiSort,
    getTable,
    onUpdateSorting: (next) => emit('update:sorting', next),
    onSortChange: (next, reason) => {
      const first = next[0];
      emit('sortChange', {
        columnId: first?.columnId ?? null,
        order: first?.order ?? null,
        sorting: next.map((item) => ({ ...item })),
        reason,
      });
    },
    onFilterChange: (nextFilters, nextSearches) => {
      const filters: Record<string, (string | number | boolean)[]> = {};
      for (const [id, values] of nextFilters) filters[id] = [...values];
      const searches: Record<string, string> = {};
      for (const [id, keyword] of nextSearches) if (keyword) searches[id] = keyword;
      emit('filterChange', { filters, searches });
    },
  });

  const patchStore = useCellPatchStore<TData>({
    dataSource,
    columnMap: sortFilter.columnMap,
    getTable,
  });

  const editingApi = useEditing<TData>({
    editConfig,
    editing,
    defaultEditing,
    columnMap: sortFilter.columnMap,
    dataSource,
    tree,
    patchStore,
    getTable,
    onUpdateEditing: (state) => emit('update:editing', state),
    onUpdateDataSource: (next) => emit('update:dataSource', next),
    onStart: (state, record) => emit('editStart', state, record),
    onChange: (state, record) => emit('editChange', state, record),
    onCommit: (state, record, nextRecord) => emit('editCommit', state, record, nextRecord),
    onPatch: (patch) => emit('editPatch', patch),
    onCancel: (state, record) => emit('editCancel', state, record),
    onValidateError: (message, state, record) => emit('editValidateError', message, state, record),
  });

  const paginationApi = usePagination({
    pagination,
    paginationPlacement,
    getFilteredTotal: () => tableInstance.value?.getRowCount() ?? dataSource.value.length,
    onPageChange: (page, pageSize) => emit('pageChange', { page, pageSize }),
  });

  const selection = useRowSelection<TData>({
    rowSelection,
    selectedRowKeys,
    defaultSelectedRowKeys,
    selectionIntent,
    defaultSelectionIntent,
    dataSource,
    paginationEnabled: paginationApi.paginationEnabled,
    rowKey,
    getTable,
    onUpdateSelectedRowKeys: (keys) => emit('update:selectedRowKeys', keys),
    onSelectChange: (keys, rows, info) => emit('selectChange', keys, rows, info),
    onUpdateSelectionIntent: (intent) => emit('update:selectionIntent', intent),
    onSelectionIntentChange: (intent, info) => emit('selectionIntentChange', intent, info),
  });

  const expand = useExpandable<TData>({
    expandable,
    tree,
    expandedRowKeys,
    defaultExpandedRowKeys,
    dataSource,
    rowKey,
    getTable,
    getExpandAriaLabel: () => resolvedLocale.value.accessibility.expandTrigger,
    onUpdateExpandedRowKeys: (keys) => emit('update:expandedRowKeys', keys),
    onExpandChange: (expanded, record) => emit('expandChange', expanded, record),
  });

  const grouping = useGrouping<TData>({
    groupBy,
    defaultGroupBy,
    columnMap: sortFilter.columnMap,
    tree,
    getTable,
    onUpdateGroupBy: (next) => emit('update:groupBy', next),
  });

  const tableExpandedState = computed(() =>
    grouping.groupingActive.value ? grouping.groupExpandedState.value : expand.expandedState.value
  );
  const onTableExpandedChange = (updater: Parameters<typeof expand.onExpandedChange>[0]) => {
    if (grouping.groupingActive.value) grouping.onGroupExpandedChange(updater);
    else expand.onExpandedChange(updater);
  };

  const pinning = useRowPinning<TData>({
    pinnedRowKeys,
    defaultPinnedRowKeys,
    dataSource,
    getTable,
    onUpdatePinnedRowKeys: (keys) => emit('update:pinnedRowKeys', keys),
  });

  return {
    ...sortFilter,
    patchStore,
    ...editingApi,
    ...paginationApi,
    ...selection,
    ...expand,
    ...grouping,
    tableExpandedState,
    onTableExpandedChange,
    ...pinning,
  };
};
