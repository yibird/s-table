# 排序

排序默认在客户端执行，适合已加载到浏览器中的中小数据集。服务端排序见 [服务端数据](./server-side)。

## 单列排序

`sorter: true` 使用默认比较，传入函数可定义业务排序。`sortDirections` 限制允许方向，`defaultSortOrder` 设置初始状态。

适用于：

- 后台列表按时间、金额或状态排序。
- 数据分析页面在有限数据集内快速比较。
- 需要自定义中文、版本号或业务优先级比较的列。

<demo vue="../../demos/s-table/sort.vue" />

## 多列排序与受控状态

默认点击新列会替换当前排序；设置 `multiSort` 后，按住 Ctrl / Meta / Shift 点击可累积多列排序。

`sorting` / `v-model:sorting` 是受控入口，数组顺序就是排序优先级；列级 `sortOrder` 适合由列配置驱动的场景，设置为 `null` 表示受控且不排序。用户操作只派发 `update:sorting` / `sortChange`，父层需要同步更新列配置；同时提供顶层 `sorting` 时，以顶层状态为准。

<demo vue="../../demos/s-table/sort-filter-advanced.vue" />

需要命令式控制时使用 `getSorting()`、`setSorting()` 和 `clearSort(columnId?)`；服务端模式监听 `sortChange`，其中 `sorting` 包含完整的多列状态。

## 接口说明

### STable Props

| 参数             | 说明                         | 类型               | 默认值  |
| ---------------- | ---------------------------- | ------------------ | ------- |
| `sorting`        | 受控多列排序状态             | `STableSortItem[]` | -       |
| `defaultSorting` | 非受控排序初始值             | `STableSortItem[]` | `[]`    |
| `multiSort`      | 允许修饰键累积多列排序       | `boolean`          | `false` |
| `manualSorting`  | 禁用客户端排序（服务端排序） | `boolean`          | `false` |

### Column 属性

| 参数               | 说明                                  | 类型                            | 默认值                  |
| ------------------ | ------------------------------------- | ------------------------------- | ----------------------- |
| `sorter`           | 启用默认或自定义排序                  | `boolean \| ((a, b) => number)` | -                       |
| `sortDirections`   | 允许切换的排序方向序列                | `STableSortOrder[]`             | `['ascend', 'descend']` |
| `defaultSortOrder` | 非受控默认排序方向                    | `STableSortOrder`               | -                       |
| `sortOrder`        | 受控排序方向；`null` 表示受控且不排序 | `STableSortOrder \| null`       | -                       |

`STableSortOrder` 为 `'ascend' | 'descend'`；`STableSortItem` 形如 `{ id: string; desc: boolean }`。

### 事件

| 事件名称         | 说明                                                   | 回调参数                               |
| ---------------- | ------------------------------------------------------ | -------------------------------------- |
| `update:sorting` | 受控排序状态变化                                       | `sorting: STableSortItem[]`            |
| `sortChange`     | 排序变化（`reason` 为 `'user'` 或 `'column-removed'`） | `{ columnId, order, sorting, reason }` |

### 实例方法

| 方法                        | 参数               | 返回值                     | 说明                              |
| --------------------------- | ------------------ | -------------------------- | --------------------------------- |
| `getSorting` / `setSorting` | `STableSortItem[]` | `STableSortItem[] \| void` | 读取或覆写完整多列排序            |
| `toggleSort`                | `columnId, multi?` | `void`                     | 切换单列或追加多列排序            |
| `clearSort` / `resetSort`   | `columnId?`        | `void`                     | 清空指定 / 全部排序，或恢复默认值 |

## 注意事项

- 用户比较器只接触原始记录，升降序反转由 TanStack 处理；不要在比较器里自行反转返回值。
- 排序激活时组件会禁用行拖拽重排，避免可见顺序与原始数据顺序错配。
- 排序、过滤、搜索三种状态相互独立，清空排序不会影响过滤条件。完整清理方式见 [排序与过滤](./sorting-filtering#命令式清理与重置状态)。
