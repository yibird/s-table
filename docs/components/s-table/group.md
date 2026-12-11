# 表头分组与行列合并

本章覆盖三类「结构化表头与单元格」能力：多级分组表头、单元格合并、按字段聚合的行分组。三者互不依赖，可以单独使用。

## 分组表头

分组列通过 `columns` 嵌套定义。父列只负责表头层级，不参与取值；叶子列才是真正的数据列。

<demo vue="../../demos/s-table/group-header.vue" />

## 单元格合并

单元格合并使用 TanStack 原生的 `spanRows`（合并相邻等值行）和 `spanColumns`（跨列声明）。两者都接受函数形式，函数上下文已适配为稳定的业务形状（`record` + `rowIndex` + `columnId`），不会把上游 Row/Column 泄漏给业务。

```ts
const columns: STableColumn<Order>[] = [
  {
    accessorKey: 'department',
    header: '部门',
    spanRows: ({ record, previousRecord }) => record.department === previousRecord.department,
  },
  { accessorKey: 'amount', header: '金额', spanColumns: ({ record }) => (record.merged ? 2 : 1) },
];
```

::: warning
虚拟列表中使用跨行合并前，需要结合排序 / 过滤顺序验证滚动布局。
:::

## 行分组与聚合

嵌套 `columns` 只生成分组表头。要按字段把**数据行**聚合成分组行，使用 `groupBy` / `v-model:groupBy`，并且参与分组的列必须设置 `groupable: true`。

可选 `getGroupingValue` 自定义分组键，`aggregation` / `aggregatedCell` 控制分组行上的汇总单元格。

```ts
const columns: STableColumn<Order>[] = [
  { accessorKey: 'department', header: '部门', groupable: true },
  { accessorKey: 'amount', header: '金额', aggregation: 'sum' },
];
```

```vue
<STable row-key="id" :columns="columns" :data-source="orders" v-model:group-by="groupBy" />
```

分组展开不走 `expandedRowKeys`，请使用 `expandAllGroups`、`collapseAllGroups`、`toggleGroup` 或 `#groupRow`。

<demo vue="../../demos/s-table/columns-grouping.vue" />

## 接口说明

### STable Props

| 参数             | 说明                                           | 类型       | 默认值 |
| ---------------- | ---------------------------------------------- | ---------- | ------ |
| `groupBy`        | 受控行分组列 ID；与 `tree` 互斥（`tree` 优先） | `string[]` | -      |
| `defaultGroupBy` | 非受控行分组初始值                             | `string[]` | `[]`   |

### Column 属性

| 参数               | 说明                                        | 类型                                        | 默认值      |
| ------------------ | ------------------------------------------- | ------------------------------------------- | ----------- |
| `columns`          | 多级分组表头的子列                          | `STableColumn<TData>[]`                     | -           |
| `spanRows`         | 合并相邻等值行                              | `boolean \| (ctx => boolean)`               | -           |
| `spanColumns`      | 声明横向跨列数                              | `number \| (ctx => number)`                 | -           |
| `groupable`        | 是否允许该列参与 `groupBy` 行分组           | `boolean`                                   | `false`     |
| `getGroupingValue` | 自定义分组键提取                            | `(record) => unknown`                       | 列 accessor |
| `aggregation`      | 分组行聚合函数                              | 内置聚合名或 `(values, records) => unknown` | -           |
| `aggregatedCell`   | 分组行聚合单元格渲染                        | `VNodeChild \| (ctx => VNodeChild)`         | 聚合结果文本 |

### 事件

| 事件名称         | 说明             | 回调参数           |
| ---------------- | ---------------- | ------------------ |
| `update:groupBy` | 受控行分组变化   | `groupBy: string[]` |

### 实例方法

| 方法                                                    | 参数                | 返回值             | 说明                                           |
| ------------------------------------------------------- | ------------------- | ------------------ | ---------------------------------------------- |
| `getGroupBy` / `setGroupBy`                             | `groupBy: string[]` | `string[] \| void` | 读取或设置分组列顺序                           |
| `expandAllGroups` / `collapseAllGroups` / `toggleGroup` | `groupRowId?`       | `void`             | 控制行分组展开状态（独立于 `expandedRowKeys`） |

### Slots

| Slot       | 作用域                              | 说明               |
| ---------- | ----------------------------------- | ------------------ |
| `groupRow` | `STableGroupRowSlotContext<TData>`  | 自定义整行分组内容 |

## 注意事项

- `tree` 与行分组互斥：同时传入时树形优先。需要按列聚合时请使用行分组，不要把同一份数据同时配成树。
- 存在任一列声明 `spanRows` / `spanColumns` 时，组件会自动启用 cellSpanning 管线；合并单元格的行列索引由 TanStack 统一计算。
- 导出 CSV 时被合并的单元格输出为空值；导出 Excel 会生成真实单元格合并，详见 [导入与导出](./export)。
