# 列宽、列序与列显示

这三项都是「运行时改变表格结构」的能力：拖拽调整列宽、调整列的显示顺序、控制列的显示与隐藏。列拖拽（鼠标交互）属于独立章节，见 [行列拖拽](./drag)。

## 调整列宽

列设置 `resizable: true` 后可拖拽调整宽度。`minWidth` / `maxWidth` 限制范围，`columnResizeMode` 控制更新发生在拖拽过程还是结束时。

<demo vue="../../demos/s-table/resizable.vue" />

## 列显示与隐藏

`hidden: true` 用于初始隐藏列。运行时列显示控制可以通过响应式地更新 `hidden`，也可以通过 `getTanStackTable()` 使用底层列可见性 API。

组件当前不内置列设置面板，工具栏由业务页面自行组织。

<demo vue="../../demos/s-table/column-visibility.vue" />

::: tip 零可见列
当所有列都被隐藏时，表格不会塌缩成一条边框线，而是按空状态渲染并给出明确提示，避免用户误以为「表格消失了」。
:::

## 命令式列顺序

实例提供 `getColumnOrder()`、`setColumnOrder()`、`resetColumnOrder()`、`swapColumns()`、`moveColumn()` 和 `moveColumnByIndex()`。这些方法只处理用户叶子列，内置拖拽、选择、展开和序号列不包含在返回顺序中。

<demo vue="../../demos/s-table/column-order-api.vue" />

## 接口说明

### STable Props

| 参数               | 说明                     | 类型                    | 默认值    |
| ------------------ | ------------------------ | ----------------------- | --------- |
| `columnResizeMode` | 列宽拖拽更新时机         | `'onChange' \| 'onEnd'` | `'onEnd'` |

### Column 属性

| 参数                              | 说明                         | 类型      | 默认值 |
| --------------------------------- | ---------------------------- | --------- | ------ |
| `width` / `minWidth` / `maxWidth` | 列宽及拖拽缩放上下限（px）   | `number`  | -      |
| `resizable`                       | 允许拖拽调整列宽             | `boolean` | `false` |
| `hidden`                          | 初始隐藏该列                 | `boolean` | `false` |
| `draggable`                       | 允许列拖拽重排               | `boolean` | `false` |

### 事件

| 事件名称                                | 说明             | 回调参数                                        |
| --------------------------------------- | ---------------- | ----------------------------------------------- |
| `columnResizeStart` / `columnResizeEnd` | 列宽拖拽开始 / 结束 | `STableColumnResizeEvent<TData>`               |
| `columnOrderChange`                     | 列拖拽排序完成   | `{ columns, columnOrder, fromIndex, toIndex }`  |

### 实例方法

| 方法                                                                        | 参数               | 返回值                                | 说明                                                     |
| --------------------------------------------------------------------------- | ------------------ | ------------------------------------- | -------------------------------------------------------- |
| `getColumnOrder` / `setColumnOrder` / `resetColumnOrder`                    | `nextOrder?`       | `string[] \| void`                    | 读取、设置或恢复用户叶子列顺序                           |
| `swapColumns` / `moveColumn` / `moveColumnByIndex`                          | `id / index`       | `void`                                | 交换或移动列位置                                         |
| `getColumnSizing` / `getColumnSize` / `setColumnSize` / `resetColumnSizing` | `columnId, width?` | `Record \| number \| boolean \| void` | 读取、设置（自动收敛至 `minWidth` / `maxWidth`）或重置列宽 |

## 注意事项

- 列宽单位是像素。`setColumnSize` 会自动把传入值收敛到该列的 `minWidth` / `maxWidth` 区间内。
- `columnResizeMode: 'onChange'` 在拖拽过程中实时更新列宽，大表下会增加重排开销；只在需要实时预览时开启。
- 隐藏全部业务列会让表格进入空状态渲染；此时行模型仍保留数据，只是没有可显示的单元格。
