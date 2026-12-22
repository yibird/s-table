# 完整 API

本页内容与 `@zchengfeng/s-table-vue` 公开导出完全一致。泛型 `TData` 表示单行数据类型，可通过右侧目录快速跳转到对应能力分组。

## STable Props

### 数据与基础外观

| 属性         | 类型                                          | 默认值     | 描述                                       |
| ------------ | --------------------------------------------- | ---------- | ------------------------------------------ |
| `dataSource` | `TData[]`                                     | `[]`       | 数据源；推荐配合 `shallowRef` 不可变更新   |
| `columns`    | `STableColumn<TData>[]`                       | `[]`       | 列定义                                     |
| `rowKey`     | `keyof TData \| (record => string \| number)` | 数组索引   | 行唯一标识；交互与虚拟滚动场景强烈建议必填 |
| `bordered`   | `boolean`                                     | `false`    | 显示外框圆角与内部网格边框                 |
| `striped`    | `boolean`                                     | `false`    | 显示斑马纹                                 |
| `size`       | `'small' \| 'middle' \| 'large'`              | `'middle'` | 表格密度尺寸                               |
| `loading`    | `boolean`                                     | `false`    | 显示加载遮罩                               |
| `seq`        | `boolean \| STableSeq<TData>`                 | `false`    | 启用序号列                                 |
| `locale`     | `STableLocaleOverrides`                       | `en_US`    | 局部语言包覆盖                             |

### 表头、容器与汇总

| 属性                     | 类型                                  | 默认值    | 描述                                      |
| ------------------------ | ------------------------------------- | --------- | ----------------------------------------- |
| `showHeader`             | `boolean`                             | `true`    | 是否渲染表头                              |
| `fixedHeader`            | `boolean`                             | `true`    | 滚动时吸顶固定表头                        |
| `title`                  | `VNodeChild \| ((ctx) => VNodeChild)` | -         | 表格上方标题，作用域含 `currentPageData`  |
| `footer`                 | `VNodeChild \| ((ctx) => VNodeChild)` | -         | 表格下方页脚，作用域含分页信息            |
| `summaryFixed`           | `boolean`                             | `false`   | 汇总栏（`Summary` / 列 `footer`）吸底固定 |
| `getPopupContainer`      | `(trigger) => HTMLElement \| null`    | `body`    | 统一浮层挂载容器                          |
| `columnResizeMode`       | `'onChange' \| 'onEnd'`               | `'onEnd'` | 列宽拖拽更新时机                          |
| `filterDropdownOpenKeys` | `string[]`                            | -         | 受控筛选面板打开列集合                    |

### 排序、过滤、搜索与分页

| 属性                  | 类型                                           | 默认值        | 描述                               |
| --------------------- | ---------------------------------------------- | ------------- | ---------------------------------- |
| `sorting`             | `STableSortItem[]`                             | -             | 受控多列排序状态                   |
| `defaultSorting`      | `STableSortItem[]`                             | `[]`          | 非受控排序初始值                   |
| `multiSort`           | `boolean`                                      | `false`       | 允许修饰键累积多列排序             |
| `pagination`          | `boolean \| STablePaginationProps`             | -             | 分页开关或配置                     |
| `paginationPlacement` | `PaginationPlacement \| PaginationPlacement[]` | `'bottomEnd'` | 分页位置，传数组可同时在多处渲染   |
| `manualPagination`    | `boolean`                                      | `false`       | 禁用客户端分页切片（服务端分页）   |
| `manualSorting`       | `boolean`                                      | `false`       | 禁用客户端排序（服务端排序）       |
| `manualFiltering`     | `boolean`                                      | `false`       | 禁用客户端过滤与搜索（服务端过滤） |

### 行选择与展开

| 属性                     | 类型                        | 默认值  | 描述                                     |
| ------------------------ | --------------------------- | ------- | ---------------------------------------- |
| `rowSelection`           | `STableRowSelection<TData>` | -       | 选择列行为配置                           |
| `selectedRowKeys`        | `STableRowKey[]`            | -       | 受控选择键集合                           |
| `defaultSelectedRowKeys` | `STableRowKey[]`            | `[]`    | 非受控选择初始值                         |
| `selectionIntent`        | `STableSelectionIntent`     | -       | 大数据选择意图；传入即开启 `intent` 模式 |
| `defaultSelectionIntent` | `STableSelectionIntent`     | -       | 非受控选择意图初始值                     |
| `expandable`             | `STableExpandable<TData>`   | -       | 展开列行为配置                           |
| `expandedRowKeys`        | `STableRowKey[]`            | -       | 受控展开键集合                           |
| `defaultExpandedRowKeys` | `STableRowKey[]`            | `[]`    | 非受控展开初始值                         |
| `defaultExpandAllRows`   | `boolean`                   | `false` | 初始展开全部可展开节点                   |
| `expandRowByClick`       | `boolean`                   | `false` | 点击行切换展开状态                       |

### 树形、分组与行固定

| 属性                   | 类型                  | 默认值 | 描述                                           |
| ---------------------- | --------------------- | ------ | ---------------------------------------------- |
| `tree`                 | `STableTree<TData>`   | -      | 树形数据读取、缩进与写回                       |
| `groupBy`              | `string[]`            | -      | 受控行分组列 ID；与 `tree` 互斥（`tree` 优先） |
| `defaultGroupBy`       | `string[]`            | `[]`   | 非受控行分组初始值                             |
| `pinnedRowKeys`        | `STablePinnedRowKeys` | -      | 受控顶部 / 底部固定行键                        |
| `defaultPinnedRowKeys` | `STablePinnedRowKeys` | -      | 非受控固定行初始值                             |

### 虚拟滚动与底层性能

| 属性                   | 类型                            | 默认值  | 描述                                     |
| ---------------------- | ------------------------------- | ------- | ---------------------------------------- |
| `virtual`              | `boolean \| STableVirtualProps` | `false` | 启用纵向 / 横向 / 双向虚拟化             |
| `scrollToBottomOffset` | `number`                        | `50`    | 触发 `scrollToBottom` 的触底阈值（px）   |
| `performance`          | `STablePerformanceConfig`       | -       | 深度监听、缓存键与动态行高保留等底层开关 |

### 编辑、框选、拖拽与结构定制

| 属性                 | 类型                                                  | 默认值  | 描述                                            |
| -------------------- | ----------------------------------------------------- | ------- | ----------------------------------------------- |
| `editConfig`         | `STableEditConfig<TData>`                             | -       | 编辑模式、触发方式、提交策略与校验              |
| `editing`            | `STableEditingState \| null`                          | -       | 受控编辑草稿                                    |
| `defaultEditing`     | `STableEditingState \| null`                          | `null`  | 非受控编辑初始值                                |
| `cellRangeSelection` | `boolean \| 'single' \| STableCellRangeSelection`     | -       | 单元格框选配置；传 `true` 直接启用多区间框选    |
| `onCellRangeCopy`    | `(payload) => boolean \| void`                        | -       | 返回 `false` 时取消内置框选复制且不拦截原生复制 |
| `keyboardNavigation` | `boolean`                                             | `true`  | 单元格键盘焦点与方向键导航                      |
| `rowDrag`            | `boolean \| fn \| STableRowDragConfig<TData>`         | `false` | 行拖拽开关、权限函数或配置                      |
| `columnDrag`         | `STableColumnDragConfig<TData>`                       | -       | 列拖拽动画、预览与拦截                          |
| `rowClassName`       | `string \| ((record, index) => string)`               | -       | 逐行附加 class                                  |
| `rowStyle`           | `CSSProperties \| ((record, index) => CSSProperties)` | -       | 逐行附加 style                                  |
| `customRow`          | `(record, index) => Record<string, unknown>`          | -       | 注入 `<tr>` 原生属性与事件                      |
| `customCell`         | `(record, index, column) => Record<string, unknown>`  | -       | 注入 `<td>` 原生属性与事件                      |
| `customHeaderCell`   | `(column) => Record<string, unknown>`                 | -       | 注入 `<th>` 原生属性与事件                      |
| `styles`             | `STableStyles`                                        | -       | 8 个语义化结构的内联样式                        |
| `classes`            | `STableClasses`                                       | -       | 8 个语义化结构的附加 class                      |

```ts
interface TableProps<TData> extends STableProps<TData> {}
```

## STable Events

Vue 模板中使用 kebab-case 事件名，TypeScript 类型保留 camelCase 键。`onCellRangeCopy` 是需要返回取消结果的 prop callback，不在 `STableEmits` 中，详见 [事件合同](./events)。分页保留 `pagination.onChange` 与 `pageChange` 双通知：推荐前者驱动请求与回填，后者仅作观察。

### 状态受控同步（`v-model`）

| Event                    | 参数                                  | 触发时机                            |
| ------------------------ | ------------------------------------- | ----------------------------------- |
| `update:dataSource`      | `dataSource: TData[]`                 | 编辑 / 行拖拽不可变提交             |
| `update:selectedRowKeys` | `keys: STableRowKey[]`                | 受控选择变化；`intent` 策略下不触发 |
| `update:selectionIntent` | `intent: STableSelectionIntent`       | 受控选择意图变化                    |
| `update:expandedRowKeys` | `keys: STableRowKey[]`                | 受控展开状态变化                    |
| `update:groupBy`         | `groupBy: string[]`                   | 受控行分组变化                      |
| `update:pinnedRowKeys`   | `keys: STablePinnedRowKeys`           | 受控固定行变化                      |
| `update:sorting`         | `sorting: STableSortItem[]`           | 受控排序状态变化                    |
| `update:editing`         | `editing: STableEditingState \| null` | 受控编辑草稿变化                    |

### 查询、布局与选择事件

| Event                                   | 参数                                           | 触发时机                                               |
| --------------------------------------- | ---------------------------------------------- | ------------------------------------------------------ |
| `sortChange`                            | `{ columnId, order, sorting, reason }`         | 排序变化（`reason` 为 `'user'` 或 `'column-removed'`） |
| `filterChange`                          | `{ filters, searches }`                        | 过滤或列搜索状态变化                                   |
| `filterDropdownOpenChange`              | `columnId, open`                               | 筛选面板请求切换显隐                                   |
| `pageChange`                            | `{ page, pageSize }`                           | 页码或页大小变化                                       |
| `selectChange`                          | `keys, rows, info`                             | 行选择变化完成；`intent` 策略下不触发                  |
| `selectionIntentChange`                 | `intent, info`                                 | 选择意图变化；不物化全量键                             |
| `expandChange`                          | `expanded: boolean, record: TData`             | 单行展开或收起                                         |
| `columnResizeStart` / `columnResizeEnd` | `STableColumnResizeEvent<TData>`               | 列宽拖拽开始 / 结束                                    |
| `columnOrderChange`                     | `{ columns, columnOrder, fromIndex, toIndex }` | 列拖拽排序完成                                         |
| `rowOrderChange`                        | `STableRowOrderChangeEvent<TData>`             | 行 / 多行 / 树拖拽完成                                 |
| `scrollToBottom`                        | 无                                             | 到达 `scrollToBottomOffset` 触底阈值                   |

### 编辑与交互事件

| Event                                               | 参数                                    | 触发时机                   |
| --------------------------------------------------- | --------------------------------------- | -------------------------- |
| `editStart` / `editChange`                          | `editing, record`                       | 编辑开始 / 草稿变化        |
| `editCommit`                                        | `editing, record, nextRecord`           | 编辑提交成功               |
| `editCancel`                                        | `editing, record`                       | 编辑取消                   |
| `editValidateError`                                 | `message, editing, record`              | 编辑校验失败               |
| `editPatch`                                         | `STableEditPatch<TData>`                | `updateMode: 'patch'` 提交 |
| `cellRangeChange`                                   | `range: STableCellRange \| null`        | 框选范围变化或清空         |
| `cellRangeSelect`                                   | `range, records`                        | 一次框选完成               |
| `rowClick` / `rowDoubleClick` / `rowContextMenu`    | `STableRowEvent<TData, MouseEvent>`     | 行点击 / 双击 / 右键       |
| `rowMouseEnter` / `rowMouseLeave`                   | `STableRowEvent<TData, MouseEvent>`     | 行悬浮进入 / 离开          |
| `cellClick` / `cellDoubleClick` / `cellContextMenu` | `STableCellEvent<TData, MouseEvent>`    | 单元格点击 / 双击 / 右键   |
| `cellMouseEnter` / `cellMouseLeave`                 | `STableCellEvent<TData, MouseEvent>`    | 单元格悬浮进入 / 离开      |
| `cellKeyDown`                                       | `STableCellEvent<TData, KeyboardEvent>` | 单元格键盘输入             |

```ts
type TableEmits<TData> = STableEmits<TData>;
```

## STable Methods

使用泛型 `STableInstance<TData>` 标注模板引用：

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue';
import type { STableInstance } from '@zchengfeng/s-table-vue';

const tableRef = useTemplateRef<STableInstance<User>>('table');

function resetQueryState() {
  tableRef.value?.clearSort('age');
  tableRef.value?.clearFilter('status');
  tableRef.value?.clearSearch();
  tableRef.value?.resetSort();
  tableRef.value?.resetFilter();
  tableRef.value?.resetSearch();
}
</script>
```

### 行选择

| 方法                 | 参数                | 返回值                  | 用途                                         |
| -------------------- | ------------------- | ----------------------- | -------------------------------------------- |
| `getSelectedRows`    | 无                  | `TData[]`               | 获取当前可解析的选中行快照                   |
| `getSelectedRowKeys` | 无                  | `STableRowKey[]`        | 获取选中键快照；`intent` `all` 模式返回 `[]` |
| `getSelectionIntent` | 无                  | `STableSelectionIntent` | 获取选择意图快照                             |
| `setSelectionIntent` | `intent`            | `void`                  | 设置选择意图                                 |
| `selectAll`          | 无                  | `void`                  | 选择全部可选行                               |
| `clearSelection`     | 无                  | `void`                  | 清空选择                                     |
| `toggleRowSelection` | `rowKey, selected?` | `void`                  | 切换或设置指定行键选择状态                   |

### 排序、过滤与搜索

| 方法                          | 参数               | 返回值                     | 用途                                              |
| ----------------------------- | ------------------ | -------------------------- | ------------------------------------------------- |
| `getSorting` / `setSorting`   | `STableSortItem[]` | `STableSortItem[] \| void` | 读取或覆写完整多列排序                            |
| `toggleSort`                  | `columnId, multi?` | `void`                     | 切换单列或追加多列排序                            |
| `clearSort` / `resetSort`     | `columnId?`        | `void`                     | 清空指定/全部排序，或恢复默认值                   |
| `getFilters` / `setFilter`    | `columnId, values` | `Record \| void`           | 读取过滤快照或写入列过滤值                        |
| `clearFilter` / `resetFilter` | `columnId?`        | `void`                     | 清空指定/全部过滤，或恢复 `defaultFilteredValues` |
| `getSearches` / `setSearch`   | `columnId, value`  | `Record \| void`           | 读取搜索快照或写入列搜索词                        |
| `clearSearch` / `resetSearch` | `columnId?`        | `void`                     | 清空指定或全部列搜索                              |

### 编辑与 O(1) 脏补丁

| 方法                             | 参数                | 返回值                       | 用途                                          |
| -------------------------------- | ------------------- | ---------------------------- | --------------------------------------------- |
| `getEditing`                     | 无                  | `STableEditingState \| null` | 获取当前活动编辑草稿快照                      |
| `startCellEdit` / `startRowEdit` | `rowKey, columnId?` | `boolean`                    | 打开单元格或整行编辑                          |
| `setEditValue`                   | `columnId, value`   | `void`                       | 更新草稿值                                    |
| `commitEdit` / `cancelEdit`      | 无                  | `Promise<boolean> \| void`   | 校验并提交，或取消编辑                        |
| `getDirtyChanges`                | 无                  | `STableEditPatch<TData>[]`   | 获取 `patch` 模式下全部未持久化脏行快照       |
| `clearDirtyChanges`              | `rowKeys?`          | `void`                       | 清理指定行或全部脏补丁与脏角标                |
| `applyCellPatches`               | `patches`           | `number`                     | O(1) 命令式批量更新单元格展示值，返回生效行数 |

### 展开、分组与行固定

| 方法                                                    | 参数                | 返回值                           | 用途                                           |
| ------------------------------------------------------- | ------------------- | -------------------------------- | ---------------------------------------------- |
| `getExpandedRowKeys`                                    | 无                  | `STableRowKey[]`                 | 获取展开键快照                                 |
| `toggleExpand` / `expandRow` / `collapseRow`            | `rowKey`            | `void`                           | 切换 / 展开 / 收起指定行                       |
| `expandAll` / `collapseAll`                             | 无                  | `void`                           | 展开 / 收起所有可展开行                        |
| `getGroupBy` / `setGroupBy`                             | `groupBy: string[]` | `string[] \| void`               | 读取或设置分组列顺序                           |
| `expandAllGroups` / `collapseAllGroups` / `toggleGroup` | `groupRowId?`       | `void`                           | 控制行分组展开状态（独立于 `expandedRowKeys`） |
| `pinRow` / `getPinnedRowKeys`                           | `rowKey, position`  | `boolean \| STablePinnedRowKeys` | 固定行至顶/底、取消固定或读取固定键快照        |

### 滚动与框选

| 方法                              | 参数                         | 返回值                            | 用途                                                       |
| --------------------------------- | ---------------------------- | --------------------------------- | ---------------------------------------------------------- |
| `scrollToRow`                     | `rowKey`                     | `boolean`                         | 定位指定行（必要时自动翻页）                               |
| `scrollToColumn`                  | `columnId`                   | `boolean`                         | 横向定位指定列                                             |
| `scrollToTop` / `scrollToBottom`  | 无                           | `void`                            | 滚动到顶部 / 底部                                          |
| `getScrollPosition` / `scrollTo`  | `{ left?, top?, behavior? }` | `{ left, top } \| void`           | 读取或设置横纵滚动偏移                                     |
| `getCellRange` / `clearCellRange` | 无                           | `STableCellRange \| null \| void` | 读取或清空当前框选范围                                     |
| `copyCellRange`                   | `options?`                   | `Promise<string>`                 | 复制当前框选内容                                           |
| `pasteCellRange`                  | `text?`                      | `Promise<number>`                 | 粘贴 TSV 文本（或剪贴板/最近复制内容）到当前选区，返回行数 |

### 列序、列宽、分页、导出与底层实例

| 方法                                                                        | 参数               | 返回值                                | 用途                                                           |
| --------------------------------------------------------------------------- | ------------------ | ------------------------------------- | -------------------------------------------------------------- |
| `getColumnOrder` / `setColumnOrder` / `resetColumnOrder`                    | `nextOrder?`       | `string[] \| void`                    | 读取、设置或恢复用户叶子列顺序                                 |
| `swapColumns` / `moveColumn` / `moveColumnByIndex`                          | `id / index`       | `void`                                | 交换或移动列位置                                               |
| `getColumnSizing` / `getColumnSize` / `setColumnSize` / `resetColumnSizing` | `columnId, width?` | `Record \| number \| boolean \| void` | 读取、设置（自动收敛至 `minWidth`/`maxWidth`）或重置列宽       |
| `getPagination` / `goToPage` / `setPageSize`                                | `page / pageSize`  | `{ current, pageSize, … } \| void`    | 读取分页快照、跳转页码或修改页大小                             |
| `getAllData` / `getCurrentPageData` / `getRowByKey`                         | `rowKey?`          | `TData[] \| TData \| undefined`       | 获取排序过滤后全量、当前页或单行快照（自动合并最新 patch）     |
| `exportCsv` / `exportCsvAsync` / `exportExcel`                              | `options?`         | `string \| Promise`                   | 同步/分块 CSV 或 Excel 适配器导出，详见 [导入与导出](./export) |
| `getExportColumns` / `getExportRows`                                        | `options / source` | `Array`                               | 获取本次导出实际参与的列或行                                   |
| `getTanStackTable`                                                          | 无                 | `Table<TableFeatures, TData>`         | 获取底层 TanStack Table **9.3.1** 实例（高阶扩展入口）         |

## Slots

列头与单元格通过列定义 `header` / `cell` 渲染，不走命名插槽。完整作用域与泛型提示见 [插槽手册](./slots)。

| Slot                | 作用域                                     | 描述                                 |
| ------------------- | ------------------------------------------ | ------------------------------------ |
| `empty`             | 无                                         | 替换空状态                           |
| `loading`           | 无                                         | 替换加载指示器                       |
| `expandedRowRender` | `record`, `index`, `expanded`              | 展开行内容                           |
| `contextMenu`       | `row`, `rowIndex`, `close`                 | 行右键菜单                           |
| `scrollToBottom`    | 无                                         | 触底状态内容                         |
| `rowDragHandle`     | `record`, `index`                          | 自定义行拖拽句柄                     |
| `cellEditor`        | `STableCellEditorSlotContext<TData>`       | 自定义单元格编辑器                   |
| `filterPanel`       | `STableFilterPanelSlotContext<TData>`      | 自定义列过滤面板                     |
| `groupRow`          | `STableGroupRowSlotContext<TData>`         | 自定义整行分组内容                   |
| `cellRangePopover`  | `STableCellRangePopoverSlotContext<TData>` | 单元格框选完成后自动锚定的弹出层     |
| `summary`           | 无                                         | `<tfoot>` 自定义汇总行               |
| `title`             | `STableTitleContext<TData>`                | 表格上方标题（优先于 `title` prop）  |
| `footer`            | `STableFooterContext<TData>`               | 表格下方页脚（优先于 `footer` prop） |

## Column API

### 数据取值与渲染

| 属性          | 类型                                | 默认值                | 描述                                        |
| ------------- | ----------------------------------- | --------------------- | ------------------------------------------- |
| `id`          | `string`                            | 由 `accessorKey` 推导 | 列唯一 ID；`accessorFn`、展示列和分组列必填 |
| `accessorKey` | `STableAccessorKey<TData>`          | -                     | 数据字段或嵌套路径（与 `accessorFn` 互斥）  |
| `accessorFn`  | `(record, index) => TValue`         | -                     | 自定义取值函数                              |
| `header`      | `VNodeChild \| (ctx => VNodeChild)` | -                     | 表头渲染                                    |
| `cell`        | `VNodeChild \| (ctx => VNodeChild)` | -                     | 单元格渲染                                  |
| `footer`      | `VNodeChild \| (ctx => VNodeChild)` | -                     | 列 Footer（自动渲染吸底/常规 `<tfoot>`）    |
| `columns`     | `STableColumn<TData>[]`             | -                     | 多级分组表头的子列                          |
| `meta`        | `STableColumnMeta`                  | -                     | 列元数据（支持模块声明合并扩展）            |

### 尺寸、布局与表头增强

| 属性                              | 类型                                       | 默认值       | 描述                                                  |
| --------------------------------- | ------------------------------------------ | ------------ | ----------------------------------------------------- |
| `width` / `minWidth` / `maxWidth` | `number`                                   | -            | 列宽及拖拽缩放上下限（px）                            |
| `align`                           | `'left' \| 'center' \| 'right'`            | `'left'`     | 内容水平对齐                                          |
| `fixed`                           | `'left' \| 'right'`                        | -            | 左右固定列                                            |
| `draggable`                       | `boolean`                                  | `false`      | 允许列拖拽重排                                        |
| `resizable`                       | `boolean`                                  | `false`      | 允许拖拽调整列宽                                      |
| `hidden`                          | `boolean`                                  | `false`      | 初始隐藏该列                                          |
| `ellipsis`                        | `boolean`                                  | `false`      | 单行超出省略（与 `autoHeight` 互斥，`ellipsis` 优先） |
| `tooltip`                         | `boolean \| string \| (ctx => VNodeChild)` | `false`      | 单元格超长悬停展示 Tooltip                            |
| `autoHeight`                      | `boolean`                                  | `false`      | 自动换行并按内容撑高（虚拟滚动下自动触发动态测量）    |
| `showMenu`                        | `boolean`                                  | `false`      | 表头显示通用菜单入口（需配合 `menuPopup`）            |
| `menuPopup`                       | `VNodeChild \| (ctx => VNodeChild)`        | -            | 表头通用菜单面板内容                                  |
| `menuIcon`                        | `VNodeChild`                               | 内置更多图标 | 自定义表头菜单触发器图标                              |

### 排序、过滤与搜索

| 属性                    | 类型                                      | 默认值                  | 描述                                  |
| ----------------------- | ----------------------------------------- | ----------------------- | ------------------------------------- |
| `sorter`                | `boolean \| ((a, b) => number)`           | -                       | 启用默认或自定义排序                  |
| `sortDirections`        | `STableSortOrder[]`                       | `['ascend', 'descend']` | 允许切换的排序方向序列                |
| `defaultSortOrder`      | `STableSortOrder`                         | -                       | 非受控默认排序方向                    |
| `sortOrder`             | `STableSortOrder \| null`                 | -                       | 受控排序方向；`null` 表示受控且不排序 |
| `filters`               | `STableFilterOption[]`                    | -                       | 过滤选项（支持树形嵌套）              |
| `onFilter`              | `(value, record) => boolean`              | -                       | 客户端过滤匹配函数                    |
| `filterMode`            | `'checkbox' \| 'custom'`                  | `'checkbox'`            | 内置多选/单选列表或自定义过滤面板     |
| `filterMultiple`        | `boolean`                                 | `true`                  | 是否多选过滤                          |
| `defaultFilteredValues` | `(string \| number \| boolean)[]`         | -                       | 默认过滤值                            |
| `filteredValue`         | `(string \| number \| boolean)[]`         | -                       | 受控过滤值                            |
| `filterIcon`            | `VNodeChild \| (ctx => VNodeChild)`       | 内置漏斗图标            | 自定义过滤触发器图标                  |
| `filterDropdownOpen`    | `boolean`                                 | -                       | 列级受控筛选面板打开状态              |
| `search`                | `boolean \| ((value, record) => boolean)` | `false`                 | 启用内置或自定义列搜索                |

### 编辑、单元格合并与分组聚合

| 属性               | 类型                                        | 默认值            | 描述                              |
| ------------------ | ------------------------------------------- | ----------------- | --------------------------------- |
| `editable`         | `boolean \| ((record, index) => boolean)`   | `false`           | 是否允许编辑                      |
| `editableTrigger`  | `'click' \| 'dblclick' \| 'manual'`         | 跟随 `editConfig` | 列级编辑触发方式                  |
| `editor`           | `'text' \| 'number' \| 'checkbox'`          | `'text'`          | 内置编辑器类型                    |
| `valueParser`      | `(value, record, index) => TValue`          | -                 | 草稿值类型转换                    |
| `valueSetter`      | `(record, value) => TData`                  | -                 | 自定义不可变写回                  |
| `spanRows`         | `boolean \| (ctx => boolean)`               | -                 | 合并相邻等值行                    |
| `spanColumns`      | `number \| (ctx => number)`                 | -                 | 声明横向跨列数                    |
| `groupable`        | `boolean`                                   | `false`           | 是否允许该列参与 `groupBy` 行分组 |
| `getGroupingValue` | `(record) => unknown`                       | 列 accessor       | 自定义分组键提取                  |
| `aggregation`      | 内置聚合名或 `(values, records) => unknown` | -                 | 分组行聚合函数                    |
| `aggregatedCell`   | `VNodeChild \| (ctx => VNodeChild)`         | 聚合结果文本      | 分组行聚合单元格渲染              |

## Pagination 配置

| 属性                                           | 类型                       | 默认值              | 描述                       |
| ---------------------------------------------- | -------------------------- | ------------------- | -------------------------- |
| `current` / `pageSize`                         | `number`                   | `1` / `10`          | 受控页码和每页条数         |
| `defaultCurrent` / `defaultPageSize`           | `number`                   | `1` / `10`          | 非受控初始值               |
| `total`                                        | `number`                   | 数据行数            | 数据总数                   |
| `pageCount`                                    | `number`                   | 由总数推算          | 服务端已知总页数时覆盖推算 |
| `disabled`                                     | `boolean`                  | `false`             | 禁用分页器                 |
| `simple`                                       | `boolean`                  | `false`             | 简洁翻页模式               |
| `hideOnSinglePage`                             | `boolean`                  | `false`             | 仅 1 页时隐藏分页器        |
| `showQuickJumper`                              | `boolean`                  | `false`             | 快速跳页输入框             |
| `showSizeChanger`                              | `boolean`                  | `false`             | 每页条数选择器             |
| `showTotal`                                    | `(total, range) => string` | -                   | 总数与当前区间文案         |
| `pageSizeOptions`                              | `number[]`                 | `[10, 20, 50, 100]` | 每页条数选项               |
| `onChange`                                     | `(page, pageSize) => void` | -                   | 分页变化回调               |
| `jumpToText` / `pageText` / `itemsPerPageText` | `string`                   | 语言包              | 文案覆盖                   |
| `selectPlaceholder` / `selectEmptyText`        | `string`                   | 语言包              | 每页条数选择器文案         |

## RowSelection 配置

| 属性                      | 类型                                                 | 默认值       | 描述                              |
| ------------------------- | ---------------------------------------------------- | ------------ | --------------------------------- |
| `type`                    | `'checkbox' \| 'radio'`                              | `'checkbox'` | 多选或单选                        |
| `align`                   | `'left' \| 'center' \| 'right'`                      | `'center'`   | 选择列对齐                        |
| `columnWidth`             | `number \| string`                                   | `62` 或 `52` | 选择列宽度                        |
| `fixed`                   | `boolean`                                            | `true`       | 固定选择列在左侧                  |
| `hideSelectAll`           | `boolean`                                            | `false`      | 隐藏全选控件与批量菜单            |
| `selections`              | `STableSelectionOption<TData>[]`                     | `[]`         | 自定义表头批量选择菜单项          |
| `strategy`                | `'keys' \| 'intent'`                                 | `'keys'`     | 状态策略；超大数据使用 `'intent'` |
| `preserveSelectedRowKeys` | `boolean`                                            | `false`      | 换页或数据移除后保留已选键        |
| `checkStrictly`           | `boolean`                                            | `true`       | 树形数据父子是否取消关联          |
| `allowCancelRadio`        | `boolean`                                            | `false`      | 单选模式下再次点击已选行是否取消  |
| `getCheckboxProps`        | `(record) => STableCheckboxProps`                    | -            | 行选择控件属性（如 `disabled`）   |
| `getTitleCheckboxProps`   | `() => STableCheckboxProps`                          | -            | 表头全选控件属性                  |
| `renderCell`              | `(checked, record, index, originNode) => VNodeChild` | -            | 自定义选择单元格内容              |

## 其他子配置对象

### `STableVirtualProps`

| 属性                 | 类型                                                 | 默认值     | 描述                           |
| -------------------- | ---------------------------------------------------- | ---------- | ------------------------------ |
| `y`                  | `boolean`                                            | -          | 启用纵向行虚拟化               |
| `x`                  | `boolean`                                            | -          | 启用横向中心列虚拟化           |
| `estimateSize`       | `number`                                             | `47`       | 动态行高初始估值（px）         |
| `rowHeight`          | `number \| ((record, index) => number \| undefined)` | -          | 固定行高快路径或按行高度函数   |
| `overscan`           | `number \| { x?: number; y?: number }`               | `15` / `3` | 视口外额外渲染的缓冲行列数     |
| `columnEstimateSize` | `number`                                             | `150`      | 未设显式宽度列的预估宽度（px） |

### `STablePerformanceConfig`

| 属性                  | 类型      | 默认值  | 描述                               |
| --------------------- | --------- | ------- | ---------------------------------- |
| `deepWatchDataSource` | `boolean` | `false` | 深度监听数据源嵌套字段原地修改     |
| `deepWatchColumns`    | `boolean` | `false` | 深度监听列配置原地修改             |
| `ignoreCellKey`       | `boolean` | `false` | 渲染缓存忽略行索引 / 列 token 变化 |
| `preserveRow`         | `boolean` | `false` | 按 `row.id` 保留已测量的动态行高   |

### `STableTree`

| 属性                 | 类型                               | 默认值       | 描述                          |
| -------------------- | ---------------------------------- | ------------ | ----------------------------- |
| `childrenColumnName` | `string`                           | `'children'` | 子节点字段名                  |
| `getChildren`        | `(record) => TData[] \| undefined` | -            | 自定义子节点读取函数          |
| `setChildren`        | `(record, children) => TData`      | -            | 编辑 / 拖拽时不可变写回子节点 |
| `indentSize`         | `number`                           | `16`         | 每层级缩进（px）              |

### `STableEditConfig`

| 属性             | 类型                                                         | 默认值         | 描述                           |
| ---------------- | ------------------------------------------------------------ | -------------- | ------------------------------ |
| `mode`           | `'cell' \| 'row'`                                            | `'cell'`       | 单元格或整行编辑               |
| `trigger`        | `'click' \| 'dblclick' \| 'manual'`                          | `'dblclick'`   | 表格级触发方式                 |
| `commitOnBlur`   | `boolean`                                                    | `false`        | 编辑器失焦自动提交             |
| `updateMode`     | `'dataSource' \| 'patch'`                                    | `'dataSource'` | 不可变替换数组或 O(1) 补丁模式 |
| `getRowEditable` | `(record, rowIndex) => boolean`                              | -              | 按行控制是否允许编辑           |
| `validate`       | `(values, record, rowIndex) => boolean \| string \| Promise` | -              | 提交前同步 / 异步校验          |

### `STableRowDragConfig` & `STableColumnDragConfig`

| 配置对象     | 属性                                             | 默认值      | 描述                                                |
| ------------ | ------------------------------------------------ | ----------- | --------------------------------------------------- |
| `rowDrag`    | `trigger` (`'handle' \| 'row'`)                  | `'handle'`  | 手柄或整行触发（`'row'` 与框选互斥）                |
| `rowDrag`    | `multiple` / `allowTreeReparent` / `animation`   | `false`     | 多行整块拖拽 / 允许拖入树节点内部 / FLIP 动画       |
| `rowDrag`    | `ghost` / `canDrag` / `beforeDrop`               | -           | 自定义拖拽预览 / 权限判定 / 异步落点拦截            |
| `columnDrag` | `animation` / `ghost` / `canDrag` / `beforeDrop` | `false` / - | 列 FLIP 动画 / 自定义预览 / 权限判定 / 异步落点拦截 |

### `STableExpandable`、`STableCellRangeSelection`、`STableCopyOptions`、`STableSeq`

- **`STableExpandable`**：`multiple` (`true`)、`columnWidth` (`40`)、`expandIcon`、`expandIconColumnIndex` (`0`)、`fixed` (`true`)、`isRowExpandable`。
- **`STableCellRangeSelection`**：`multi` (`true`)、`formatRangeCellText`、`toggleRowSelection` (`boolean | 'selectionColumn'`，默认 `false`，与 Surely Vue 一致默认和行选择 Checkbox 完全独立；设 `'selectionColumn'` 或 `true` 可开启联动翻转)、`popover`（`{ placement?: 'bottom-end' | …, offset?: 8, minCells?: 2 }`，配置 `#cellRangePopover` 弹出层定位与触发阈值；翻页后框选行不在当前页会自动清空并派发 `cellRangeChange(null)`）。
- **`STableCopyOptions`**：`delimiter` (`'\t'`)、`includeHeaders` (`false`)、`writeToClipboard` (`true`)、`preventFormulaInjection` (`true`，防御电子表格公式注入)。
- **`STableSeq`**：`title`（语言包“序号”）、`columnWidth` (`60`)、`align` (`'center'`)、`fixed` (`true`)、`startIndex` (`1`)、`paginate` (`true`)、`renderCell`。

## Summary Components

`SummaryRow` 提供默认插槽并渲染 `<tr>`；`SummaryCell` Props：

| 属性       | 类型                | 默认值   | 描述                                     |
| ---------- | ------------------- | -------- | ---------------------------------------- |
| `colSpan`  | `number`            | `1`      | 跨列数                                   |
| `align`    | `STableColumnAlign` | `'left'` | 内容对齐                                 |
| `columnId` | `string`            | -        | 按列 ID 自动继承固定列 sticky 偏移与边框 |
| `index`    | `number`            | -        | 未传 `columnId` 时按可见叶子列索引匹配   |
