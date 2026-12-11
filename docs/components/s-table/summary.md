# 页眉、页脚与合计

表格提供四个不同位置的附加区域：表格上方的标题（`title`）、下方的页脚（`footer`）、`<tfoot>` 汇总行（`#summary` / 列 `footer`），以及让汇总行吸底的 `summaryFixed`。

## 标题与页脚

`title` 与 `footer` 都可以接收 VNode 或渲染函数，函数形式可拿到当前页数据与分页信息，适合渲染「当前页 N 人」「第 X 页 · 共 Y 条」这类上下文文案。

同名的 `#title` / `#footer` 插槽优先于 prop。

<demo vue="../../demos/s-table/title-footer.vue" />

## 列级 Footer

列定义上的 `footer` 会渲染为 `<tfoot>` 汇总行，声明式写法适合「合计」「小计」这类固定文案；`summaryFixed` 让该行固定在滚动容器底部。

<demo vue="../../demos/s-table/column-footer-fixed.vue" />

## 自定义汇总行

需要跨列合并、对齐或复杂计算时，使用 `SummaryRow` / `SummaryCell` 组件在 `#summary` 插槽内自行编排。`SummaryCell` 传 `columnId` 后会自动继承该列的固定列 sticky 偏移与边框。

<demo vue="../../demos/s-table/summary.vue" />

## 页脚区域

`footer` 渲染在表格下方、分页器附近，适合放置说明文案、导出按钮或数据更新时间。

<demo vue="../../demos/s-table/footer.vue" />

## 接口说明

### STable Props

| 参数           | 说明                                       | 类型                                  | 默认值  |
| -------------- | ------------------------------------------ | ------------------------------------- | ------- |
| `title`        | 表格上方标题，作用域含 `currentPageData`   | `VNodeChild \| ((ctx) => VNodeChild)` | -       |
| `footer`       | 表格下方页脚，作用域含分页信息             | `VNodeChild \| ((ctx) => VNodeChild)` | -       |
| `summaryFixed` | 汇总栏（`Summary` / 列 `footer`）吸底固定  | `boolean`                             | `false` |

### Column 属性

| 参数     | 说明                                     | 类型                                  | 默认值 |
| -------- | ---------------------------------------- | ------------------------------------- | ------ |
| `footer` | 列 Footer，自动渲染为常规或吸底 `<tfoot>` | `VNodeChild \| ((ctx) => VNodeChild)` | -      |

### Slots

| Slot      | 作用域                       | 说明                                 |
| --------- | ---------------------------- | ------------------------------------ |
| `title`   | `STableTitleContext<TData>`  | 表格上方标题（优先于 `title` prop）  |
| `footer`  | `STableFooterContext<TData>` | 表格下方页脚（优先于 `footer` prop） |
| `summary` | 无                           | `<tfoot>` 自定义汇总行               |

`STableTitleContext` 提供 `currentPageData`；`STableFooterContext` 提供 `currentPage`、`pageSize`、`total`。

### SummaryCell Props

| 参数       | 类型                | 默认值   | 说明                                     |
| ---------- | ------------------- | -------- | ---------------------------------------- |
| `colSpan`  | `number`            | `1`      | 跨列数                                   |
| `align`    | `STableColumnAlign` | `'left'` | 内容对齐                                 |
| `columnId` | `string`            | -        | 按列 ID 自动继承固定列 sticky 偏移与边框 |
| `index`    | `number`            | -        | 未传 `columnId` 时按可见叶子列索引匹配   |

### 语义化样式入口

`styles` / `classes` 提供 `footer`、`summary`、`summaryCell` 三个槽位用于定制这三个区域，详见 [样式与主题](./css)。

## 注意事项

- 列 `footer` 与 `#summary` 插槽同时存在时，插槽内容生效；两者不要重复声明同一行汇总。
- `summaryFixed` 依赖滚动容器产生溢出。表格没有固定高度时汇总行不会吸底。
- 汇总值应基于「当前页」还是「全量数据」计算由业务决定——组件不会自动聚合，需要自行从 `currentPageData` 或 `getAllData()` 取数。
