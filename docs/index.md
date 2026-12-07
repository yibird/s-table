---
layout: home

hero:
  name: STable
  text: 高性能 Vue 3 数据表格
  tagline: 基于 TanStack Table 与 TanStack Virtual 构建，提供类型安全的列定义、百万级零白屏虚拟滚动与电子表格级编辑体验。
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/getting-started
    - theme: alt
      text: 能力总览
      link: /components/s-table
    - theme: alt
      text: API 参考
      link: /components/s-table/api

features:
  - title: 百万级零白屏虚拟引擎
    details: CSS Grid + translate3d 合成层定位、DOM 行池复用、高度缩放压缩与方向性动态 overscan，支持行列双向虚拟化与固定列对齐。
  - title: 电子表格级 O(1) 编辑
    details: 内置 O(1) 脏补丁存储（10 万行提交亚毫秒级）、零抖动编辑态、防裁切校验气泡，并支持 F2/Enter/Tab 导航与 Excel/TSV 批量粘贴。
  - title: 类型安全与 Headless 架构
    details: 基于 TypeScript 构建独立公开类型边界（STableColumn、STableSlots、STableInstance），隔离上游变动，保持完整泛型推导。
  - title: 全栈企业工作台能力
    details: 覆盖排序、过滤、搜索、分页、行选择（含大数据 Intent 模式）、展开与树形、行分组聚合、框选复制、右键菜单与行列树拖拽。
  - title: 双主题 Design Token 体系
    details: 完整的明暗双主题 CSS Variables（全量 WCAG AA 对比度）、多实例主题隔离、Teleport 浮层自动继承与语义化 styles/classes。
  - title: 轻量按需打包
    details: 核心主包 ~66 KiB gzip，导出工具独立拆分至 @zchengfeng/s-table-vue/export 子路径，内置可复用 UI 原语与 AntD Wave 动效。
---

## 快速安装

::: code-group

```sh [pnpm]
pnpm add @zchengfeng/s-table-vue
```

```sh [npm]
npm install @zchengfeng/s-table-vue
```

:::

## 文档快速导览

| 阅读目标                              | 推荐入口                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 3 分钟接入第一个表格                  | [快速开始](/guide/getting-started) · [基础用法](/components/s-table/basic)                            |
| 查阅列定义、固定列、合并与分组        | [列与单元格](/components/s-table/columns) · [排序、过滤与搜索](/components/s-table/sorting-filtering) |
| 处理十万级数据与高频编辑              | [虚拟滚动](/components/s-table/virtual) · [单元格与整行编辑](/components/s-table/editing)             |
| 对接服务端分页 / 排序 / 过滤          | [服务端数据](/components/s-table/server-side) · [最佳实践与性能](/components/s-table/best-practices)  |
| 速查 Props / Events / Methods / Token | [完整 API](/components/s-table/api) · [样式与主题](/components/s-table/css)                           |

## 核心能力一览

下面这个交互示例同时启用了行选择、排序、过滤、搜索、内联编辑、固定列、列宽拖拽、行列拖拽、分页、加载态、CSV 导出与数据快照读取，可直接作为业务表格的起点。

<demo vue="./demos/s-table/home-overview.vue" />
