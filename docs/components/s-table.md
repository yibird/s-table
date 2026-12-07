# STable 能力总览

STable 是面向 Vue 3 与 TypeScript 的数据表格组件，使用独立稳定的公开 API 描述列、状态与实例能力，底层结合 TanStack Table 与 TanStack Virtual 驱动行模型与虚拟视口。

## 快速体验

基础用法只需提供 `columns` 和 `dataSource`；涉及行选择、展开、编辑、拖拽或虚拟滚动时请提供稳定唯一的 `rowKey`。

<demo vue="../demos/s-table/basic.vue" />

## 分层能力地图

### 基础与列能力

| 领域       | 已支持能力                                                                                                                      | 文档                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 基础展示   | 边框圆角、斑马纹、三种尺寸、吸顶表头、固定行、空状态、加载遮罩、国际化、标题与页脚                                              | [基础用法](./s-table/basic)        |
| 列与单元格 | `accessorKey` / `accessorFn`、列 Helper、多级分组表头、单元格合并、行分组聚合、固定列、列宽拖拽、隐藏、省略与 Tooltip、表头菜单 | [列与单元格](./s-table/columns)    |
| 分页与序号 | 受控/非受控分页、多位置与简洁模式、序号列、列 Footer 与吸底汇总                                                                 | [分页与序号](./s-table/pagination) |
| 样式与主题 | 明暗双主题 Design Token、多实例主题隔离、Teleport 浮层继承、8 个语义化 `styles` / `classes` 槽位                                | [样式与主题](./s-table/css)        |

### 数据处理与大数据

| 领域       | 已支持能力                                                                                              | 文档                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 排序与过滤 | 单列/多列排序、受控排序、内置/自定义过滤面板、列搜索、命令式清理与重置                                  | [排序、过滤与搜索](./s-table/sorting-filtering)             |
| 行选择     | Checkbox / Radio、禁用行、受控键、跨页保留、自定义批量选择、大数据 `intent` 选择模式                    | [行选择](./s-table/selection)                               |
| 展开与树形 | 详情展开、异步加载详情、树形缩进与选择、跨层级树拖拽                                                    | [展开行](./s-table/expandable) · [树形数据](./s-table/tree) |
| 服务端数据 | `manualPagination` / `manualSorting` / `manualFiltering` 全手动接入与并发防竞态模式                     | [服务端数据](./s-table/server-side)                         |
| 虚拟滚动   | CSS Grid + `translate3d`、DOM 行池复用、百万行高度压缩零白屏、固定/动态行高、横向与双向虚拟化、触底检测 | [虚拟滚动](./s-table/virtual)                               |

### 工作台与高级交互

| 领域       | 已支持能力                                                                                           | 文档                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 表格编辑   | 单元格/整行编辑、O(1) Patch Store、零抖动编辑态、防裁切校验气泡、F2/Enter/Tab 键盘流、Excel/TSV 粘贴 | [单元格与整行编辑](./s-table/editing)                                   |
| 框选与事件 | 鼠标/键盘多区间框选、焦点锚点高亮、安全复制（防公式注入）、完整行/格原生事件                         | [框选与交互事件](./s-table/interactions) · [事件合同](./s-table/events) |
| 拖拽排序   | 行拖拽（句柄/整行）、多行整块拖拽、列拖拽、树节点拖入、FLIP 动画与异步 `beforeDrop` 拦截             | [行列拖拽](./s-table/drag)                                              |
| 右键菜单   | 行级自定义菜单、键盘导航、自定义浮层挂载容器                                                         | [右键菜单](./s-table/context-menu)                                      |
| 导入与导出 | 同步/分块异步 CSV、可插拔 Excel 适配器、数据快照读取、`./export` 独立子路径、业务导入接入            | [导入与导出](./s-table/export)                                          |

## 状态归属模型

STable 对高频业务状态采用「受控 / 非受控并存」的一致契约：

- **选择与展开**：`selectedRowKeys`、`selectionIntent`、`expandedRowKeys` 均支持 `v-model` 受控或 `default*` 初始值。
- **分页**：可通过 `pagination.current` / `pageSize` / `onChange` 受控，或通过 `defaultCurrent` / `defaultPageSize` 交由组件管理。
- **排序与过滤**：`sorting`、列 `sortOrder`、`filteredValue` 可受控；接入后端时打开 `manualSorting`、`manualFiltering`、`manualPagination`。
- **互斥与隔离规则**：
  - `tree` 与 `groupBy` 互斥（同时传入时 `tree` 优先）；行分组展开使用独立 ID 空间，通过 `expandAllGroups` / `collapseAllGroups` / `toggleGroup` 控制。
  - `rowDrag.trigger = 'row'` 与 `cellRangeSelection` 互斥（启用整行拖拽时框选自动关闭）。
  - 编辑草稿通过 `v-model:editing` 受控；`updateMode: 'patch'` 使用内置 O(1) Patch Store 局部刷新而不替换 `dataSource`。

## 与 SurelyVue 的关系

STable 已覆盖 SurelyVue Table 的主要业务工作流，并额外提供完整的数据导入与按需导出子路径。它保留 TanStack 风格的数据与列模型而非无差异克隆，完整能力对比与薄适配策略见 [SurelyVue 迁移](./s-table/surelyvue-compat)。

## 延伸阅读

- 完整 Props / Events / Methods / Column 定义：[完整 API](./s-table/api)
- 插槽与泛型推导：[插槽手册](./s-table/slots) · [TypeScript 类型](./s-table/types)
- 性能预算与排错：[最佳实践与性能](./s-table/best-practices) · [常见问题](./s-table/faq)
