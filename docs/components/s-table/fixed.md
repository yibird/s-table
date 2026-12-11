# 固定表头、固定列与固定行

三者都依赖 sticky 定位，但作用方向不同：固定表头作用于纵向滚动，固定列作用于横向滚动，固定行把指定数据行钉在容器顶部或底部。

## 固定表头

`fixedHeader` 默认为 `true`，在容器滚动时保持表头可见。表格本身不提供独立的 `height` 属性——通过 `style` 或外部 class 设置根节点高度后，表头才会真正产生吸顶效果；不设置高度时，表格随内容自然撑开。

<demo vue="../../demos/s-table/fixed-header.vue" />

## 固定列

列上设置 `fixed: 'left' | 'right'` 使用 sticky 定位。固定列必须配置明确的 `width`，并确保表格总宽度大于容器宽度以产生横向滚动。

固定列与选择列、序号列、展开列等内置列共存时，内置列始终排在最外侧。

<demo vue="../../demos/s-table/fixed-columns.vue" />

## 固定行

`pinnedRowKeys`（或受控的 `v-model:pinned-row-keys`）可以把指定行固定在顶部或底部；实例方法 `pinRow()` / `getPinnedRowKeys()` 用于命令式操作。

<demo vue="../../demos/s-table/basic-pinned-rows.vue" />

## 接口说明

### STable Props

| 参数                     | 说明                                        | 类型                                  | 默认值 |
| ------------------------ | ------------------------------------------- | ------------------------------------- | ------ |
| `showHeader`             | 是否渲染表头                                | `boolean`                             | `true` |
| `fixedHeader`            | 纵向滚动时吸顶固定表头                      | `boolean`                             | `true` |
| `pinnedRowKeys`          | 受控顶部 / 底部固定行键                     | `STablePinnedRowKeys`                 | -      |
| `defaultPinnedRowKeys`   | 非受控固定行初始值                          | `STablePinnedRowKeys`                 | -      |
| `columnResizeMode`       | 列宽拖拽更新时机                            | `'onChange' \| 'onEnd'`               | `'onEnd'` |

### Column 属性

| 参数    | 说明                             | 类型                   | 默认值 |
| ------- | -------------------------------- | ---------------------- | ------ |
| `fixed` | 左右固定列                       | `'left' \| 'right'`    | -      |
| `width` | 列宽；固定列必须显式声明         | `number`               | -      |

### 事件

| 事件名称               | 说明             | 回调参数                        |
| ---------------------- | ---------------- | ------------------------------- |
| `update:pinnedRowKeys` | 受控固定行变化   | `keys: STablePinnedRowKeys`     |

### 实例方法

| 方法                 | 参数               | 返回值                    | 说明                              |
| -------------------- | ------------------ | ------------------------- | --------------------------------- |
| `pinRow`             | `rowKey, position` | `boolean`                 | 固定行至顶 / 底，或取消固定       |
| `getPinnedRowKeys`   | 无                 | `STablePinnedRowKeys`     | 读取固定键快照                    |

`STablePinnedRowKeys` 形如 `{ top: STableRowKey[]; bottom: STableRowKey[] }`。

### 相关 CSS Token

| Token                    | 说明                             |
| ------------------------ | -------------------------------- |
| `--s-color-shadow-fixed` | 固定列滚动边缘柔和渐变阴影       |
| `--s-z-index-cell-fixed` | 固定单元格堆叠层级（默认 `2`）   |
| `--s-z-index-header`     | 表头堆叠层级（默认 `10`）        |

## 注意事项

- 固定列未显式设宽时，组件会锁定为 TanStack 默认 150px，保证 DOM 实际列宽与 sticky 偏移一致；显式宽度仍是推荐做法。
- 固定列 + 横向虚拟化时，左右固定列始终常驻且自动对齐，只有中心列参与虚拟化。
- 固定行依赖稳定 `rowKey`。使用默认数组索引作为 `rowKey` 时，数据增删后固定目标会漂移到其他行。
