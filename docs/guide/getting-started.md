# 快速开始

## 1. 安装

::: code-group

```sh [pnpm]
pnpm add @zchengfeng/s-table-vue
```

```sh [npm]
npm install @zchengfeng/s-table-vue
```

:::

## 2. 引入组件与样式

在应用入口或页面中显式引入样式表，随后即可使用 `<STable>`：

```vue
<script setup lang="ts">
import { STable, type STableColumn } from '@zchengfeng/s-table-vue';
import '@zchengfeng/s-table-vue/style.css';

interface User {
  id: number;
  name: string;
  department: string;
  score: number;
}

const columns: STableColumn<User>[] = [
  { accessorKey: 'id', header: 'ID', width: 80, sorter: true },
  { accessorKey: 'name', header: '姓名', search: true },
  { accessorKey: 'department', header: '部门' },
  { accessorKey: 'score', header: '评分', align: 'right', sorter: true },
];

const dataSource: User[] = [
  { id: 1, name: 'Alice', department: 'Engineering', score: 94 },
  { id: 2, name: 'Bob', department: 'Design', score: 88 },
];
</script>

<template>
  <STable row-key="id" bordered :columns="columns" :data-source="dataSource" />
</template>
```

::: tip 强烈建议始终提供稳定的 `row-key`
启用行选择、展开行、编辑、拖拽或虚拟滚动时，请务必设置稳定且唯一的 `row-key`（字段名或函数），避免使用默认数组索引在排序/筛选后造成状态错位。
:::

## 3. 切换暗黑模式

STable 内置完整暗黑主题变量（全量 WCAG AA 对比度），在任意祖先节点（如 `<html>` 或容器）添加 `data-theme="dark"` 或 `.dark` 类名即可自动切换：

```html
<html data-theme="dark">
  <!-- 或 <html class="dark"> -->
</html>
```

局部品牌色覆盖和浮层主题继承详见 [样式与主题](/components/s-table/css)。

## 4. 按需导入导出工具

如果仅在工具模块中使用 CSV / Excel 适配器能力，请从独立子路径导入，避免引入表格渲染代码：

```ts
import { buildCsvContent, registerSTableExcelAdapter } from '@zchengfeng/s-table-vue/export';
```

## 5. 本地开发（Monorepo）

```sh
pnpm install
pnpm build
pnpm test
pnpm docs:dev
```

## 推荐阅读路径

- 了解全部模块与状态归属：[能力总览](/components/s-table)
- 浏览常见交互示例：[基础用法](/components/s-table/basic) · [列与单元格](/components/s-table/columns)
- 应对大数据与高频编辑：[虚拟滚动](/components/s-table/virtual) · [单元格与整行编辑](/components/s-table/editing)
