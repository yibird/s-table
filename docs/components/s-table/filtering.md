# 过滤

过滤默认在客户端执行。配置 `filters` 后表头显示过滤入口，`onFilter(value, record)` 决定行是否保留。服务端过滤见 [服务端数据](./server-side)。

## 内置过滤面板

`filterMode` 支持 `checkbox` 和 `custom`；`filterMultiple` 控制是否多选（单选请配置 `filterMultiple: false`）。单选列表再次点击已选项或点击底部「重置」都会清空该列过滤。

<demo vue="../../demos/s-table/filter.vue" />

## 自定义过滤面板

`filterMode: 'custom'` 不要求提供 `filters` 选项：面板自行渲染输入控件，把草稿写入 `selectedKeys`，确定后由 `onFilter` 判断行是否保留。适合关键字搜索、价格区间、级联选择等无法用固定选项表达的条件。

<demo vue="../../demos/s-table/filter-custom-panel.vue" />

## 受控过滤

过滤值应使用可序列化的 `string | number | boolean`。默认值通过 `defaultFilteredValues` 提供；列级 `filteredValue` 可由外部完全控制。

下面的示例同时受控 `sorting` 与列级 `filteredValue`，便于接入外部查询状态。

<demo vue="../../demos/s-table/filtering-controlled.vue" />

## 接口说明

### STable Props

| 参数               | 说明                                     | 类型      | 默认值  |
| ------------------ | ---------------------------------------- | --------- | ------- |
| `manualFiltering`  | 禁用客户端过滤与搜索（服务端过滤）       | `boolean` | `false` |
| `filterDropdownOpenKeys` | 受控筛选面板打开列集合             | `string[]` | -     |

### Column 属性

| 参数                    | 说明                              | 类型                                | 默认值       |
| ----------------------- | --------------------------------- | ----------------------------------- | ------------ |
| `filters`               | 过滤选项（支持树形嵌套）          | `STableFilterOption[]`              | -            |
| `onFilter`              | 客户端过滤匹配函数                | `(value, record) => boolean`        | -            |
| `filterMode`            | 内置多选 / 单选列表或自定义面板   | `'checkbox' \| 'custom'`            | `'checkbox'` |
| `filterMultiple`        | 是否多选过滤                      | `boolean`                           | `true`       |
| `defaultFilteredValues` | 默认过滤值                        | `(string \| number \| boolean)[]`   | -            |
| `filteredValue`         | 受控过滤值                        | `(string \| number \| boolean)[]`   | -            |
| `filterIcon`            | 自定义过滤触发器图标              | `VNodeChild \| (ctx => VNodeChild)` | 内置漏斗图标 |
| `filterDropdownOpen`    | 列级受控筛选面板打开状态          | `boolean`                           | -            |

### 事件

| 事件名称                  | 说明                   | 回调参数                    |
| ------------------------- | ---------------------- | --------------------------- |
| `filterChange`            | 过滤或列搜索状态变化   | `{ filters, searches }`     |
| `filterDropdownOpenChange` | 筛选面板请求切换显隐  | `columnId, open`            |

### 实例方法

| 方法                          | 参数               | 返回值           | 说明                                              |
| ----------------------------- | ------------------ | ---------------- | ------------------------------------------------- |
| `getFilters` / `setFilter`    | `columnId, values` | `Record \| void` | 读取过滤快照或写入列过滤值                        |
| `clearFilter` / `resetFilter` | `columnId?`        | `void`           | 清空指定 / 全部过滤，或恢复 `defaultFilteredValues` |

### Slots

| Slot          | 作用域                             | 说明               |
| ------------- | ---------------------------------- | ------------------ |
| `filterPanel` | `STableFilterPanelSlotContext<TData>` | 自定义列过滤面板 |

`#filterPanel` 作用域提供 `selectedKeys`、`setSelectedKeys`、`confirm`、`reset` 与 `close`。

## 注意事项

- 未提供 `onFilter` 时，组件会复用 accessor 值做枚举精确匹配，保证客户端筛选可用。
- 过滤与列搜索会同时作用于行模型；清空过滤不会清除搜索词，反之亦然。
- 启用 `manualFiltering` 后，组件不再应用过滤条件，但列仍需配置 `filters` 或 `search` 以显示交互入口。
