# 虚拟滚动

虚拟滚动仅挂载视口附近的可见行或中心列，适合海量数据连续浏览。`virtual` 默认为 `false`；传 `true` 开启纵向虚拟化，对象模式通过 `x` / `y` 分别控制横纵两轴。

::: tip 零白屏百万级渲染引擎架构
开启纵向虚拟化后，STable 会自动切换至专为大数据设计的渲染管线：

- **CSS Grid + `translate3d` 合成层**：表头、表体与汇总栏共享单一 `--s-table-grid-cols` 列轨道，数据行通过 GPU `translate3d` 绝对定位，滚屏零整表重排。
- **DOM 行池复用**：按稳定槽位复用 `<tr>` 节点，快速滚屏期间不频繁销毁/重建整行 DOM。
- **百万行高度缩放压缩**：当逻辑总高度超过浏览器 CSS 最大像素安全上限时，自动启用平滑线性高度映射，100 万行滚动到底部无截断、无白屏。
- **方向性动态 Overscan**：根据滚屏速度与方向自动向前倾斜缓冲行，降低猛滑白屏概率。
:::

纵向虚拟化可与客户端分页或 `manualPagination` 服务端分页组合（虚拟器仅消费当前页行模型）；需要全量连续滚动时设置 `:pagination="false"`，并务必为表格提供明确高度（如 `style="height: 480px"`）。

## 基础虚拟列表

示例可在 10,000 行基础列表、5,000 行展开行和 5,000 行选择之间切换，点击运行后再生成数据，三种场景均使用稳定 `rowKey`。

<demo vue="../../demos/s-table/virtual.vue" manual />

## 固定行高快路径

所有主行等高时显式设置 `rowHeight`，组件会跳过逐行 `ResizeObserver` 测量，获得最低 CPU 开销与最稳定的滚动帧率。

```ts
const virtual: STableVirtualProps = {
  y: true,
  x: false,
  rowHeight: 44,
  overscan: 20,
};
```

以下示例默认运行 10,000 行，可切换到 50,000 / 100,000 行实测滚屏流畅度。

<demo vue="../../demos/s-table/virtual-100k.vue" manual />

## 动态行高

行内容可能多行折行或高度不一致时，不要设置 `rowHeight`，改用 `estimateSize` 提供初始估值；组件会在渲染后按需测量真实高度并缓存。

```ts
const virtual: STableVirtualProps = {
  y: true,
  x: false,
  estimateSize: 56,
  overscan: 15,
};
```

<demo vue="../../demos/s-table/virtual-dynamic-height.vue" manual />

## 横向与双向虚拟化

开启 `x: true` 后仅渲染横向视口附近的中心列，左右 `fixed` 列始终常驻且自动对齐。`overscan` 支持 `{ x, y }` 对象分别指定横向缓冲列数与纵向缓冲行数；未设显式宽度的列使用 `columnEstimateSize` 估算。

<demo vue="../../demos/s-table/virtual-horizontal.vue" manual />

## 滚动触底

通过顶层 prop `scrollToBottomOffset` 设置距底部多少像素触发 `scrollToBottom` 事件（默认 `50`），配合 `#scrollToBottom` 插槽展示加载提示。

<demo vue="../../demos/s-table/scroll-to-bottom.vue" />

::: warning 请求防重入
用户停留在底部区域时条件可能被重复满足，请在业务请求层维护 `loading` 与 `hasMore` 标志位防止重复拉取。
:::

## 实例滚动定位

通过实例方法 `scrollToRow(rowKey)`、`scrollToColumn(columnId)`、`scrollToTop()`、`scrollToBottom()`、`scrollTo({ left, top, behavior })` 实现命令式定位；目标键不存在时 `scrollToRow` 返回 `false`。

<demo vue="../../demos/s-table/virtual-instance-scroll.vue" />

## 函数式行高与性能开关

```ts
const virtual: STableVirtualProps = {
  y: true,
  x: false,
  rowHeight: (record, index) => (record.expanded ? 88 : 44),
  overscan: { x: 2, y: 10 },
};
```

- `rowHeight` 返回有限正数时作为该行精确高度/估值；任意可见列启用 `autoHeight: true` 时强制走动态测量。
- `performance.preserveRow: true` 按 `row.id` 保留已测量高度；`performance.deepWatchDataSource` / `deepWatchColumns` 用于兼容原地修改数据或列配置。

<demo vue="../../demos/s-table/popup-rowheight-perf.vue" />

## 数据量与方案选型

| 数据量与来源                 | 推荐方案                                                                  |
| ---------------------------- | ------------------------------------------------------------------------- |
| 数百行以内                   | 普通渲染或分页，通常无需开启虚拟滚动                                      |
| 数千至数万行（已在内存）     | 开启 `virtual`；等高行优先设固定 `rowHeight`                              |
| 十万行以上（服务端可分页）   | 优先服务端分页 / 游标加载（`manualPagination`），减少浏览器对象与内存占用 |
| 十万至百万行（必须连续滚动） | 固定 `rowHeight` + `shallowRef` + 稳定列引用 + `updateMode: 'patch'` 编辑 |
