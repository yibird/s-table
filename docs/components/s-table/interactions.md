# 框选与交互事件

STable 提供面向数据工作台的单元格框选、键盘范围操作与原生交互事件。动态数据场景应提供稳定 `rowKey`。

## 单元格范围选择

`cellRangeSelection` 支持 `true`、`'single'`（单选区间）或配置对象。内置以下交互：

- **方向键**：点击单元格后，上下左右移动选区。
- **Tab / Shift+Tab**：移动到下一个 / 上一个单元格，跨行自动首尾衔接。
- **拖拽**：从单元格按下并拖动，连续扩展矩形范围。
- **点击 / 拖拽序号列（`seq`）**：单击序号格一键选中整行全部业务列，拖拽或 `Shift + 点击` 选中连续多行，配合 `Ctrl / ⌘ + C / V` 快速完成整行复制粘贴。
- **Ctrl / ⌘ + 拖拽**：在 `multi` 未关闭时追加或切换多个区间。
- **Shift + 点击**：以当前 focus 单元格为锚点，选中到点击单元格之间的矩形。
- **Ctrl / ⌘ + Shift + 方向键**：把选区扩展到该方向最后一个可选单元格。
- **Ctrl / ⌘ + 点击 / 拖拽**：始终追加独立区间（对齐 Surely Vue，重叠区间不挖洞，按重叠层数叠加加深底色并保留各自外框）。
- **Ctrl / ⌘ + A**：全选当前行模型中的可选单元格。
- **Ctrl / ⌘ + C**：复制选区；可通过 `formatRangeCellText` 自定义文本。

<demo vue="../../demos/s-table/cell-range.vue" />

`cellRangeChange` 在范围变化时触发，也可能返回 `null`；`cellRangeSelect` 在一次框选完成后触发，并返回范围覆盖的行记录。

框选的范围、边界和单元格值直接由 TanStack Table 的 `cellSelectionFeature` 提供。展开列、序号列和拖拽句柄等内部列不参与框选和复制文本序列化；Checkbox 选择列允许框选但不进入复制/统计文本。

当同时启用 Checkbox 行选择与单元格框选时，可通过 `cellRangeSelection.toggleRowSelection` 控制框选与行勾选的联动方式：

- `false`（默认，对齐 Surely Vue）：框选与行勾选完全独立，框选任何列均不改变行勾选状态。
- `'selectionColumn'`：框选范围覆盖选择列时，松开鼠标按行翻转选中状态（未选中 → 选中，已选中 → 取消选中，禁用行自动跳过）；仅框选业务列时与行勾选互不干扰。
- `true`：框选任意列的多格范围时均翻转覆盖行的选中状态。

右键点击已有选区内的单元格会保留当前选区（便于弹出批量右键菜单）；右键点击选区外单元格则将该单元格设为 1×1 选区。拖拽框选过程中 `cellRangeChange` 实时触发，松开鼠标后 `cellRangeSelect` 触发一次。此外，`rowDrag.trigger = 'row'` 整行拖拽与 `cellRangeSelection` 互斥，同时配置时整行拖拽优先并禁用单元格框选。

实例方法 `getCellRange()` 返回活动范围快照，`getCellRanges()` 返回全部区间，`clearCellRange()` 清空当前范围：

```ts
instance.setCellRange({ startRow: 0, startCol: 0, endRow: 1, endCol: 2 });
instance.addCellRange({ startRow: 3, startCol: 1, endRow: 3, endCol: 1 });
instance.clearCellRange();
```

## 复制框选内容

框选后按 `Ctrl+C`（macOS 为 `Command+C`），组件会按行列顺序生成制表符分隔文本，可直接粘贴到 Excel、WPS 或 Google Sheets。实例方法 `copyCellRange()` 复用相同的序列化逻辑。

<demo vue="../../demos/s-table/cell-range-copy.vue" />

`onCellRangeCopy` 在写入剪贴板前同步调用，它是可取消 **prop callback**，不是 `STableEmits` 中的普通通知。载荷包含 `range`、`text`、`columnIds`、`source` 和原生 `nativeEvent`。`source` 为 `keyboard`、`clipboard` 或 `api`。返回 `false` 会跳过框选写入；原生 `copy` 事件此时不会 `preventDefault()`，浏览器仍可复制用户在单元格内选中的文本。未提供或返回其他值时默认允许，并接管剪贴板。包装组件须直接透传此 prop，或返回回调结果；不要通过 emit 转发。

实例 API 复制多个范围时，`text` 包含所有参与范围，`range` 与 `columnIds` 仍是活动范围的元数据，不是完整文本的边界或全局列映射。当前 `ranges: 'all'` 的 `columnIds` 可能包含内部列 ID，但文本已排除内部列，不应直接按下标配对。

复制文本默认会给以 `= + - @`、制表符或回车开头的字段加上单引号前缀，避免粘贴到 Excel 时触发公式。可通过 `copyCellRange({ preventFormulaInjection: false })` 关闭。翻页后若框选行已不在当前页，范围会被清空。

需要对接自定义剪贴板协议时，在框选配置中提供 `formatRangeCellText`。上下文包含活动范围、值矩阵、列 ID、列标题和复制来源：

```ts
const cellRangeSelection = {
  formatRangeCellText: ({ values, headers }) =>
    [headers.join(','), ...values.map((row) => row.join(','))].join('\n'),
};
```

```vue
<STable
  :columns="columns"
  :data-source="data"
  :cell-range-selection="true"
  :on-cell-range-copy="({ text }) => canCopy(text)"
/>
```

## 原生交互事件

组件已公开行和单元格的点击、双击、右键、悬浮进入/离开事件；开启 `keyboardNavigation` 后还会触发 `cellKeyDown`。完整载荷参阅[行与单元格事件](./events)。不要绕过公开事件绑定内部 DOM class，因为虚拟滚动和内部结构调整会使这种做法不稳定。

<demo vue="../../demos/s-table/events.vue" />

## 键盘框选与多区间 API

聚焦单元格后支持 Ctrl/Cmd+A、Shift+方向键、Escape。实例 API 可读取和操作多个区间：

```ts
instance.getCellRanges();
instance.setCellRange({ startRow: 0, startCol: 0, endRow: 1, endCol: 2 });
instance.addCellRange({ startRow: 3, startCol: 1, endRow: 3, endCol: 1 }, { mode: 'include' });
instance.focusCell(0, 1);
instance.clearCellRange();
```

<demo vue="../../demos/s-table/keyboard-range.vue" />

## 框选弹出层（`#cellRangePopover`）

如果希望在**框选完成后自动弹出一个轻量浮层**（例如实时展示合计、平均值、最值或快捷操作按钮），可以直接使用 `#cellRangePopover` 插槽。

插槽作用域 `STableCellRangePopoverSlotContext<TData>` 提供完整的框选上下文：

- **位置坐标**：`range`、`ranges`（多区间）、`startRow`、`endRow`、`startCol`、`endCol`
- **框选数据与列**：`rows`（覆盖的行记录）、`columns` / `columnIds`（覆盖的业务列，已排除内部功能列）、`values`（二维值矩阵）、`cells`（扁平业务单元格明细 `{ record, rowKey, rowIndex, column, columnId, columnIndex, value }`，多区间重叠已去重且合并未持久化编辑补丁）
- **快捷操作与交互细节**：提供 `copy(options?)`、`clearRange()`、`close()`；拖拽过程中自动隐藏以免遮挡视野，松手后自动锚定到框选区域旁并随表格滚动更新（滚出视口自动隐藏），不抢占键盘焦点；可通过 `cellRangeSelection.popover` 配置 `placement`（默认 `'bottom-end'`）、`offset`（默认 `8`）和 `minCells`（默认 `2`）；与 `#contextMenu` 互斥（打开右键菜单时自动隐藏弹出层，避免叠层）。

```vue
<STable
  :columns="columns"
  :data-source="data"
  :cell-range-selection="{ popover: { placement: 'bottom-end', minCells: 2 } }"
>
  <template #cellRangePopover="{ cells, close }">
    <span>已选 {{ cells.length }} 格</span>
    <button type="button" @click="close()">关闭</button>
  </template>
</STable>
```

<demo vue="../../demos/s-table/cell-range-popover.vue" />
