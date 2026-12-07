# 最佳实践与性能

表格性能由数据规模、行模型重算频率、实际挂载 DOM 节点数与单格渲染复杂度共同决定。遵循下列实践可在十万至百万级数据下依然保持丝滑交互。

## 推荐写法

### 1. 保持 `columns` 与配置引用稳定

静态列直接声明为模块常量；依赖权限或语言时使用 `computed`，避免在模板表达式中内联创建新数组或新对象。

```ts
const columns = computed<STableColumn<User>[]>(() => [
  { accessorKey: 'name', header: locale.value.name },
  ...(canViewSalary.value
    ? [{ accessorKey: 'salary', header: locale.value.salary } as STableColumn<User>]
    : []),
]);
```

### 2. 大数组使用 `shallowRef` + 不可变更新

超过数千条记录时使用 `shallowRef` 托管 `dataSource`，避免 Vue 对每个大对象做递归 Proxy 代理：

```ts
const dataSource = shallowRef<User[]>(initialUsers);

async function refresh() {
  dataSource.value = await api.listUsers();
}
```

仅在确实需要原地修改嵌套字段时开启 `performance.deepWatchDataSource` / `performance.deepWatchColumns`；不要仅为了 `push` / `splice` 开启深度监听。

### 3. 大表高频编辑优先使用 `updateMode: 'patch'`

默认不可变提交适合中小数据表；当数据量超过 10,000 行且需要高频改数或批量粘贴时，切换至 `editConfig.updateMode = 'patch'`：

- 内置 O(1) Patch Store 仅局部刷新目标单元格（10 万行提交实测 `< 0.1ms`，对比全量替换 `~433ms`）；
- 通过 `getDirtyChanges()` 批量持久化至后端，保存成功后调用 `clearDirtyChanges()` 清除脏角标。

### 4. 始终提供稳定唯一的 `rowKey`

```vue
<STable row-key="id" :columns="columns" :data-source="dataSource" />
```

唯一且不可变的 `rowKey` 是行选择、详情展开、编辑草稿、拖拽排序与虚拟行池复用的基础。

### 5. 按需引入导出工具

只使用 CSV / Excel 导出辅助函数而不渲染表格的模块，走独立子路径以获得最优 Tree-shaking：

```ts
import { buildCsvContent, registerSTableExcelAdapter } from '@zchengfeng/s-table-vue/export';
```

## 避免的反模式

| 反模式                                                                     | 隐患                                   | 推荐替代                                                             |
| -------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------- |
| 模板中写 `:columns="createColumns()"` 或 `:data-source="list.filter(...)"` | 每次父组件更新都重建行模型与单元格缓存 | 提升为 `computed`                                                    |
| `watch(dataSource, ..., { deep: true })`                                   | 大数组任意字段变动都触发 O(n) 递归遍历 | 监听 `editCommit` / `editPatch` 等明确业务事件                       |
| `pagination.onChange` 与 `@page-change` 同时发请求                         | 同一次翻页触发两次接口请求             | 用 `pagination.onChange` 驱动请求，`@page-change` 仅作日志/埋点      |
| 给大表全选跨页使用 `selectedRowKeys` 数组                                  | 十万级键数组导致序列化与响应式开销剧增 | 启用 `rowSelection.strategy = 'intent'` + `v-model:selection-intent` |
| 用 `!important` 覆盖固定列 `position` 或虚拟行 `transform`                 | 破坏 sticky 偏移与 GPU 合成层定位      | 使用 Design Token（`--s-*`）或语义化 `styles` / `classes`            |

## 大数据分级策略

| 数据量级                           | 推荐架构策略                                                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **≤ 1,000 行**                     | 普通渲染或客户端分页，无需开启虚拟滚动                                                                                |
| **1,000 ~ 50,000 行**              | 开启 `virtual`；等高行务必指定 `rowHeight` 走零测量快路径                                                             |
| **50,000 ~ 100,000+ 行（可分页）** | 开启 `manualPagination` / `manualSorting` / `manualFiltering`，仅向前端传递当前页                                     |
| **十万 ~ 百万行（连续滚动）**      | 启用 `virtual` 固定行高 + `shallowRef` + `updateMode: 'patch'` + `strategy: 'intent'`，内置高度缩放压缩确保无截断白屏 |

::: info 开发态性能告警
开发环境会在非虚拟大表、50K+ 本地 Row Model、100K+ 未完整 `manual*` 化数据和 10K+ 受控 key 数组时输出控制台提示，帮助在上线前发现隐患。
:::

## TanStack 行模型边界

- 排序、过滤、分页、选择、展开、列显隐/固定/列宽均由内部 TanStack Table **9.3.1** 统一维护，单元格渲染上下文缓存采用有界 LRU（默认上限 1000 行）防止长时浏览内存膨胀。
- `getTanStackTable()` 是面向高阶扩展的底层逃生舱，普通业务优先使用 STable 实例方法以降低上游升级风险。

## 生产性能验证

请始终在生产构建下采集真实指标（首屏长任务、滚动帧率、内存峰值与包体预算）：

```sh
pnpm build
pnpm check:bundle-size
pnpm docs:build
pnpm docs:preview
```
