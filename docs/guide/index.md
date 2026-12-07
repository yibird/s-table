# 介绍

**STable** 是面向 Vue 3 与 TypeScript 的高性能企业级数据表格组件，底层基于 `@tanstack/vue-table` 与 `@tanstack/vue-virtual` 构建，采用 Monorepo 分层架构：

- **`@zchengfeng/s-table-core`**：框架无关的数据模型、状态机、滚动数学与剪贴板工具（导出工具独立拆分至 `./export` 子路径）。
- **`@zchengfeng/s-table-vue`**：Vue 3 渲染引擎、响应式组合式状态、可复用内部 UI 原语（含 AntD 风格 Wave 动效与通用浮层 `Popup`）及明暗双主题样式。

## 适用场景

| 场景类别           | 典型需求                                                           | 推荐章节                                                                                             |
| ------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| **常规后台列表**   | 排序、过滤、搜索、分页、行选择、序号列                             | [基础用法](/components/s-table/basic) · [排序、过滤与搜索](/components/s-table/sorting-filtering)    |
| **复杂报表与树形** | 多级分组表头、行列合并、行分组聚合、树形展开、汇总栏               | [列与单元格](/components/s-table/columns) · [树形数据](/components/s-table/tree)                     |
| **海量数据工作台** | 十万至百万级零白屏滚动、固定列、横向/双向虚拟化、触底加载          | [虚拟滚动](/components/s-table/virtual) · [服务端数据](/components/s-table/server-side)              |
| **电子表格级交互** | O(1) 脏补丁编辑、键盘导航与 TSV 粘贴、框选复制、右键菜单、行列拖拽 | [单元格与整行编辑](/components/s-table/editing) · [框选与交互事件](/components/s-table/interactions) |

## 核心设计原则

1. **稳定且解耦的公开类型边界**：`STableColumn<TData>`、`STableSlots<TData>` 与 `STableInstance<TData>` 隔离了 TanStack 内部类型变更，业务侧可获得精确泛型提示而无需关心上游升级波动。
2. **受控与非受控并存**：选择、展开、排序、过滤、分页、分组、固定行与编辑草稿均支持按需受控（`v-model`）或交由组件内部管理。
3. **默认极简、按需渐进**：基础表格只需要 `columns` 和 `dataSource`；复杂能力通过显式配置启用，导出工具可经由 `@zchengfeng/s-table-vue/export` 按需引入。
4. **可定制的视觉层次**：通过 CSS Variables Token 体系定制明暗主题与品牌色，通过 `styles` / `classes` 定制 8 个稳定结构插槽，不依赖易碎的内部 DOM 类名。

## 下一步

- 3 分钟跑通第一个表格：[快速开始](./getting-started)
- 查看完整功能地图与状态模型：[STable 能力总览](/components/s-table)
- 查阅完整接口定义：[完整 API](/components/s-table/api)
