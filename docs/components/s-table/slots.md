# 插槽

STable 的插槽用于替换状态内容或扩展特定区域。列头和单元格不使用命名插槽，而是在列定义中通过 `header` / `cell` 渲染函数完成。

## 插槽总览

| Slot                | 参数                                                                   | 类型                                                  | 描述                    |
| ------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------- |
| `empty`             | 无                                                                     | `() => VNodeChild`                                    | 替换整个空状态          |
| `loading`           | 无                                                                     | `() => VNodeChild`                                    | 替换加载指示器          |
| `expandedRowRender` | `record`, `index`, `expanded`                                          | `{ record: TData; index: number; expanded: boolean }` | 展开行内容              |
| `contextMenu`       | `row`, `rowIndex`, `close`                                             | `STableContextMenuSlotContext<TData>`                 | 行右键菜单              |
| `scrollToBottom`    | 无                                                                     | `() => VNodeChild`                                    | 触底状态内容            |
| `rowDragHandle`     | `record`, `index`                                                      | `{ record: TData; index: number }`                    | 替换行拖拽句柄内容      |
| `cellEditor`        | 编辑目标、草稿值和提交操作                                             | `STableCellEditorSlotContext<TData>`                  | 自定义单元格编辑器      |
| `filterPanel`       | 列、选择值和面板操作                                                   | `STableFilterPanelSlotContext<TData>`                 | 自定义列过滤面板        |
| `groupRow`          | 分组值、数量和展开操作                                                 | `STableGroupRowSlotContext<TData>`                    | 自定义整行分组内容      |
| `cellRangePopover`  | 框选范围坐标、行、列、值矩阵、单元格明细与 `copy`/`clearRange`/`close` | `STableCellRangePopoverSlotContext<TData>`            | 框选后自动锚定的弹出层  |
| `summary`           | 无                                                                     | `() => VNodeChild`                                    | 表格 `<tfoot>` 汇总区域 |
| `title`             | `currentPageData`                                                      | `STableTitleContext<TData>`                           | 表格上方标题            |
| `footer`            | `currentPageData`, `currentPage`, `pageSize`, `total`                  | `STableFooterContext<TData>`                          | 表格下方通用页脚        |

`title` / `footer` 插槽优先于对应 prop，作用域与函数 prop 一致。`currentPageData` 为当前最终行模型的原始记录快照：客户端分页时是过滤/排序后的当前页；不分页时是过滤/排序后的全部数据；`manualPagination` 时是传入的服务端当前页（不再次切片），不是仅虚拟窗口内的可见行。静态 title/footer 不需要创建此快照。

```vue
<STable :columns="columns" :data-source="dataSource">
  <template #title="{ currentPageData }">本页 {{ currentPageData.length }} 条</template>
  <template #footer="{ currentPage, pageSize, total }">
    第 {{ currentPage }} 页 · {{ pageSize }} 条/页 · 共 {{ total }} 条
  </template>
</STable>
```

## 类型安全

`STableSlots<TData>` 是组件公开 Slot 的唯一类型合同。通常 Vue 能从 `columns` 和
`dataSource` 推导 `TData`；当页面存在多个候选类型或模板推导不稳定时，可用
`@vue-generic` 显式锁定行类型。此后 `record`、`row` 和拖拽句柄参数都会获得准确提示，
错误字段会在 `vue-tsc` 阶段被拒绝，无需 `as` 断言。

<demo vue="../../demos/s-table/type-safe-slots.vue" />

## empty

```vue
<STable :columns="columns" :data-source="[]">
  <template #empty>
    <div>暂无符合条件的数据</div>
  </template>
</STable>
```

## 完整示例

<demo vue="../../demos/s-table/empty.vue" />

## loading

```vue
<STable loading :columns="columns" :data-source="dataSource">
  <template #loading>
    <span>正在同步订单...</span>
  </template>
</STable>
```

<demo vue="../../demos/s-table/custom-loading.vue" />

## expandedRowRender

必须同时提供 `expandable`。`expanded` 表示当前展开状态，`record` 保留 `TData` 类型。

```vue
<STable row-key="id" :expandable="{}" :columns="columns" :data-source="dataSource">
  <template #expandedRowRender="{ record, index, expanded }">
    <section v-if="expanded">
      第 {{ index + 1 }} 行：{{ record.description }}
    </section>
  </template>
</STable>
```

<demo vue="../../demos/s-table/expandable.vue" />

## contextMenu

```vue
<STable :columns="columns" :data-source="dataSource">
  <template #contextMenu="{ row, rowIndex, close }">
    <button type="button" @click="openDetail(row, rowIndex, close)">查看详情</button>
  </template>
</STable>
```

操作结束后调用 `close()`。右键点击空状态或表头不会提供数据行。

<demo vue="../../demos/s-table/context-menu.vue" />

## scrollToBottom

```vue
<STable
  :virtual="{ y: true, x: false }"
  :scroll-to-bottom-offset="80"
  :columns="columns"
  :data-source="dataSource"
  @scroll-to-bottom="loadMore"
>
  <template #scrollToBottom>
    <span v-if="loadingMore">加载更多...</span>
  </template>
</STable>
```

<demo vue="../../demos/s-table/scroll-to-bottom.vue" />

## rowDragHandle

```vue
<STable row-drag :columns="columns" :data-source="dataSource">
  <template #rowDragHandle="{ record, index }">
    <span :title="`移动 ${record.name}`">{{ index + 1 }} ⋮⋮</span>
  </template>
</STable>
```

<demo vue="../../demos/s-table/drag-advanced.vue" />

## cellEditor

插槽收到 `record`、`rowKey`、`rowIndex`、`column`、`columnId`、`value`、`setValue`、`commit` 和 `cancel`。它只替换编辑控件，草稿、校验和提交仍由表格管理。可运行示例见[自定义编辑器](./editing#自定义编辑器)。

```vue
<template #cellEditor="{ value, setValue, commit, cancel }">
  <MyDatePicker
    :model-value="value"
    @update:model-value="setValue"
    @confirm="commit"
    @cancel="cancel"
  />
</template>
```

<demo vue="../../demos/s-table/editing-custom-editor.vue" />

## filterPanel

列设置 `filterMode: 'custom'` 后使用该插槽。`setSelectedKeys` 更新面板草稿，`confirm` 应用过滤，`reset` 清空草稿，`close` 只关闭浮层。可运行示例见[自定义过滤面板](./sorting-filtering#自定义过滤面板)。

```vue
<template #filterPanel="{ selectedKeys, setSelectedKeys, confirm, reset }">
  <StatusPicker :model-value="selectedKeys" @update:model-value="setSelectedKeys" />
  <button type="button" @click="reset">重置</button>
  <button type="button" @click="confirm">确定</button>
</template>
```

<demo vue="../../demos/s-table/filter-custom-panel.vue" />

## groupRow

行分组激活后，可用该插槽替换默认分组行。作用域包含 `groupRowId`、`columnId`、`groupValue`、`count`、`depth`、`expanded` 和 `toggle()`。`groupRowId` 可传给实例方法 `toggleGroup`。

```vue
<template #groupRow="{ groupValue, count, expanded, toggle }">
  <button type="button" @click="toggle">
    {{ expanded ? '▾' : '▸' }} {{ groupValue }}（{{ count }}）
  </button>
</template>
```

<demo vue="../../demos/s-table/columns-grouping.vue" />

## cellRangePopover

框选完成后自动锚定在框选区域旁的弹出层（默认选中 ≥ 2 个业务单元格时显示，不抢占键盘焦点），提供 `range`、`ranges`、`startRow`、`endRow`、`startCol`、`endCol`、`rows`、`columns`、`columnIds`、`values`、`cells` 以及 `copy`、`clearRange`、`close`，可通过 `cellRangeSelection.popover` 自定义 `placement`、`offset` 与 `minCells`。

```vue
<template #cellRangePopover="{ cells, close }">
  <span>共 {{ cells.length }} 格</span>
  <button type="button" @click="close()">关闭</button>
</template>
```

<demo vue="../../demos/s-table/cell-range-popover.vue" />

## summary

<demo vue="../../demos/s-table/summary.vue" />

```vue
<script setup lang="ts">
import { SummaryCell, SummaryRow } from '@zchengfeng/s-table-vue';
</script>

<template>
  <STable :columns="columns" :data-source="dataSource">
    <template #summary>
      <SummaryRow>
        <SummaryCell :index="0" :col-span="2">合计</SummaryCell>
        <SummaryCell :index="2" align="right">{{ total }}</SummaryCell>
      </SummaryRow>
    </template>
  </STable>
</template>
```

## footer

提供 `#footer` 插槽或 `footer` 属性即可渲染 Footer 容器，无需额外开关。

```vue
<STable :columns="columns" :data-source="dataSource">
  <template #footer>
    <div>共 {{ dataSource.length }} 条记录</div>
  </template>
</STable>
```

<demo vue="../../demos/s-table/footer.vue" />
