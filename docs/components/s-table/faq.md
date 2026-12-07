# 常见问题

按业务主题归类的高频问题与排查指南，可通过右侧目录快速定位。

## 数据与响应式

### 修改 `dataSource` 后为什么没有刷新？

确认更新方式与响应式容器一致。普通 `ref` 可跟踪数组修改；`shallowRef` 需要替换 `.value` 引用，例如 `dataSource.value = [...dataSource.value, row]`。如需原地修改嵌套字段，可按需开启 `performance.deepWatchDataSource`。

### 为什么 `accessorKey` 没有生效？

字段必须存在于行数据中。嵌套路径支持点语法（如 `profile.name`）；动态计算值请改用带必填 `id` 的 `accessorFn`。

### 为什么 `accessorFn` 提示缺少 `id`？

函数无法像字段路径那样推导出稳定列标识，因此 `id` 为必填项，它同时作为排序、过滤、固定列和拖拽排序的唯一键。

### 如何让 `columns` 获得完整 TypeScript 泛型推导？

显式声明 `const columns: STableColumn<User>[]`，或使用 `createSTableColumnHelper<User>()`，避免使用无泛型的 `STableColumn[]`。

## 列定义与布局样式

### 为什么固定列没有生效？

固定列应配置明确 `width`，且全部列总宽度超过容器宽度产生横向滚动时才会呈现固定与滚动阴影效果。同时确认祖先节点没有 `overflow: hidden` 等破坏 `position: sticky` 的样式。

### 为什么固定表头没有吸顶滚动？

`fixedHeader` 默认开启，但滚动容器需要有限高度才能产生内部纵向滚动。请给 `<STable>` 设置明确高度（如 `style="height: 400px"`）。

### `Summary` 和 `Footer` 有什么区别？为什么 `#footer` 没显示？

- **`Summary`（`#summary` 或列 `footer`）**：渲染为与列严格对齐的 `<tfoot>`，适合合计行，可通过 `summaryFixed` 吸底固定。
- **`Footer`（`#footer` 或 `footer` prop）**：渲染在表格下方的通用内容区，适合备注、说明或状态栏；提供对应插槽或 prop 后自动渲染，无需额外开关。

### 如何自定义某一行的 class/style，或覆盖主题颜色？

- **逐行样式**：使用 `rowClassName(record, rowIndex)` 与 `rowStyle(record, rowIndex)`。
- **结构区域**：使用 `classes` / `styles` 的 8 个语义化槽位。
- **颜色与暗黑主题**：在 `.s-table` 实例或祖先节点覆盖 `--s-*` CSS Variables，详见 [样式与主题](./css)。

## 排序、过滤与分页

### 如何对接服务端排序、过滤和分页？

同时启用 `manualSorting`、`manualFiltering`、`manualPagination`，监听 `sortChange`、`filterChange` 和 `pagination.onChange`，请求新数据后替换 `dataSource`。组件不会自动发请求。

### 为什么翻页请求执行了两次？

通常是同时在 `pagination.onChange` 和 `@page-change` 中都触发了接口请求。推荐以 `pagination.onChange` 作为唯一请求入口，`@page-change` 仅用于观察、日志或埋点。

### 如何命令式清空或重置排序、过滤与搜索？

通过 `STableInstance<TData>` ref 调用：

- **清空**：`clearSort(columnId?)`、`clearFilter(columnId?)`、`clearSearch(columnId?)`（省略 `columnId` 清空全部）。
- **恢复默认值**：`resetSort()`、`resetFilter()`、`resetSearch()`（恢复 `defaultSorting` / `defaultSortOrder` / `defaultFilteredValues`）。

## 选择、展开、树形与分组

### 为什么选择状态在排序或过滤后错位？

通常是使用了默认的数组索引作为行键。务必传入稳定唯一的 `row-key="id"`。

### 为什么 `v-model:selectedRowKeys` 更新后又被还原？

受控状态需要由父组件接收并持久保存；请检查是否在接口回调中用旧数据覆盖了 `selectedRowKeys`。

### 如何跨服务端分页保留选中状态？

设置 `rowSelection.preserveSelectedRowKeys: true` 并在父组件维护键集合；当前页未加载的行只保留键，`getSelectedRows()` 仅返回当前可解析的记录。超大数据跨页全选请切换至 `rowSelection.strategy = 'intent'`。

### 树形数据（`tree`）和行分组（`groupBy`）可以同时用吗？

两者互斥：同时传入时以 `tree` 优先，`groupBy` 会被忽略。参与分组的列必须声明 `groupable: true`；分组行使用独立展开空间，需调用 `expandAllGroups` / `collapseAllGroups` / `toggleGroup` 而非 `expandedRowKeys`。

## 虚拟滚动、编辑与交互

### `virtual` 能和分页一起使用吗？

可以。开启分页时虚拟器只渲染当前页的可视窗口；需要连续浏览完整数据集时显式传入 `:pagination="false"`。

### 为什么设置了固定 `rowHeight` 后行内容重叠？

固定行高快路径要求所有主行等高。若存在自动换行（`autoHeight`）或高度不均的行，请移除 `rowHeight`，改用 `estimateSize` 开启按需动态测量。

### 为什么 `scrollToBottom` 会触发多次？

只要滚动位置仍停留在 `scrollToBottomOffset` 阈值内，数据或布局变化可能再次触发。请在请求层通过 `loading` 和 `hasMore` 做好防重入控制。

### 十万行大表如何兼顾流畅滚动与快速编辑？

采用组合配置：`virtual: { y: true, rowHeight: 44 }` + `shallowRef` 托管 `dataSource` + `editConfig: { updateMode: 'patch' }`（O(1) 脏补丁存储，避免每次改格复制整表数组），提交后端后调用 `clearDirtyChanges()`。

### 如何监听普通行点击与双击？

直接监听 `@row-click`、`@row-double-click`、`@row-context-menu`、`@row-mouse-enter` / `@row-mouse-leave`；事件载荷统一包含 `{ record, rowKey, rowIndex, event }`。
