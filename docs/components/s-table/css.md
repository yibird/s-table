# 样式与主题

STable 采用 **Design Token（CSS Variables）+ 语义化 `styles` / `classes`** 双层定制体系：

- **色彩、对比度、暗黑模式、圆角与阴影**：通过 `--s-*` CSS Variables 覆盖，Teleport 到 `body` 的所有浮层（Filter / Search / HeaderMenu / Select / ContextMenu / Tooltip）在打开时会自动采集并同步触发节点上的全部 `--s-*` 变量。
- **结构布局与局部排版**：通过稳定的 8 个语义化 `styles` / `classes` 槽位定制，避免耦合内部 DOM 类名。
- **无障碍与偏好遵循**：内置明暗双主题 `color-scheme` 声明、全量 Dark Mode WCAG AA（≥ 4.5:1）对比度校调，并统一响应 `prefers-reduced-motion: reduce`。

## Design Token 清单（Light / Dark 对照）

所有默认值声明于 `:root`，暗色覆盖作用于 `[data-theme='dark']` 与 `.dark` 祖先节点。

### 品牌与语义色

| CSS Variable                | Light 默认值             | Dark 默认值               | 说明                                                |
| --------------------------- | ------------------------ | ------------------------- | --------------------------------------------------- |
| `--s-primary-color`         | `#1677ff`                | `#1668dc`                 | 品牌实心主色（Primary 按钮、复选框填充）            |
| `--s-primary-color-text`    | `var(--s-primary-color)` | `#4096ff`                 | 品牌前景文本 / 轮廓 / 图标高亮色（Dark 下 ≥ 5.4:1） |
| `--s-primary-color-hover`   | `color-mix(82%, white)`  | `color-mix(76%, white)`   | 主色 hover 态（暗色域内独立重算）                   |
| `--s-primary-color-active`  | `color-mix(88%, black)`  | `color-mix(82%, black)`   | 主色 active 态（暗色域内独立重算）                  |
| `--s-color-error`           | `#ff4d4f`                | `#ff4d4f`                 | 错误 / 危险操作 / 编辑器校验失败色                  |
| `--s-color-error-hover`     | `#ff7875`                | `#ff7875`                 | 危险态 hover                                        |
| `--s-color-error-active`    | `#d9363e`                | `#d9363e`                 | 危险态 active                                       |
| `--s-color-error-bg`        | `rgba(255, 77, 79, 0.1)` | `rgba(255, 77, 79, 0.18)` | 危险态浅底 / 校验失败柔光圈                         |
| `--s-color-dirty-indicator` | `#fa8c16`                | `#e89a3c`                 | 脏单元格右上角琥珀三角提示色                        |

### 表面与状态背景色

| CSS Variable                          | Light 默认值                   | Dark 默认值                    | 说明                                                           |
| ------------------------------------- | ------------------------------ | ------------------------------ | -------------------------------------------------------------- |
| `--s-color-bg-cell`                   | `#fff`                         | `#141414`                      | 表体单元格画布背景                                             |
| `--s-color-bg-header`                 | `#fafafa`                      | `#1d1d1d`                      | 表头与分组行背景                                               |
| `--s-color-bg-elevated`               | `#fff`                         | `#1f1f1f`                      | 浮层抬升表面（Popup / Filter / Search / Select / ContextMenu） |
| `--s-color-bg-tooltip`                | `#1f1f1f`                      | `#2b2b2b`                      | Tooltip 深底表面（明暗主题均不刺眼反转）                       |
| `--s-color-text-tooltip`              | `rgba(255, 255, 255, 0.92)`    | `rgba(255, 255, 255, 0.92)`    | Tooltip 反色文本                                               |
| `--s-color-bg-row-hover`              | `#f7f7f7`                      | `#262626`                      | 普通行 hover 背景                                              |
| `--s-color-bg-row-selected`           | `#f0f7ff`                      | `#141b28`                      | 选中行背景                                                     |
| `--s-color-bg-row-selected-hover`     | `#dbe9ff`                      | `#162339`                      | 选中行 hover 背景                                              |
| `--s-color-bg-row-striped`            | `#fafafa`                      | `#1a1a1a`                      | 斑马纹偶数行背景                                               |
| `--s-color-bg-row-striped-hover`      | `#f0f0f0`                      | `#262626`                      | 斑马纹偶数行 hover 背景                                        |
| `--s-color-bg-row-expanded`           | `#fafafa`                      | `#1a1a1a`                      | 展开详情行背景                                                 |
| `--s-color-bg-footer`                 | `#fafafa`                      | `#1d1d1d`                      | 页脚背景                                                       |
| `--s-color-bg-summary`                | `#fafafa`                      | `#1a1a1a`                      | 汇总行（`<tfoot>`）背景                                        |
| `--s-color-bg-drag-source`            | `#e6f4ff`                      | `#111a2c`                      | 行拖拽源背景                                                   |
| `--s-color-bg-cell-editing`           | `color-mix(10% 主色)`          | `color-mix(20% 主色)`          | 编辑态整格高亮背景                                             |
| `--s-color-bg-cell-range`             | `color-mix(8% 主色)`           | `color-mix(16% 主色)`          | 单元格框选高亮背景（优先级高于行 hover）                       |
| `--s-color-bg-cell-range-active`      | `color-mix(14% 主色)`          | `color-mix(24% 主色)`          | 选中行与框选交集高亮背景                                       |
| `--s-color-bg-cell-range-focused`     | `var(--s-color-bg-cell-range)` | `var(--s-color-bg-cell-range)` | 框选焦点格背景                                                 |
| `--s-color-bg-disabled`               | `#f5f5f5`                      | `rgba(255, 255, 255, 0.08)`    | 禁用控件背景                                                   |
| `--s-color-bg-loading`                | `rgba(255, 255, 255, 0.72)`    | `rgba(20, 20, 20, 0.72)`       | 加载遮罩背景                                                   |
| `--s-color-loading-track` / `-active` | 主色 16% / 主色                | 亮主色 30% / 亮主色            | 加载指示器轨道与圆点                                           |

### 边框、文本、交互与滚动条

| CSS Variable                           | Light 默认值                   | Dark 默认值                    | 说明                                                       |
| -------------------------------------- | ------------------------------ | ------------------------------ | ---------------------------------------------------------- |
| `--s-color-border`                     | `#e8e8e8`                      | `#333333`                      | 主分隔线（表格外框、表头底线、汇总与固定行边界）           |
| `--s-color-border-secondary`           | `#f0f0f0`                      | `#262626`                      | 内部细网格线（单元格行/列分隔、菜单分隔线）                |
| `--s-color-border-elevated`            | `#e8e8e8`                      | `#3a3a3a`                      | 浮层外轮廓描边                                             |
| `--s-color-border-header-split`        | `rgba(0, 0, 0, 0.08)`          | `rgba(255, 255, 255, 0.14)`    | 无边框模式表头短竖线                                       |
| `--s-color-border-control`             | `#d9d9d9`                      | `#424242`                      | 表单控件边框（Button / Input / Checkbox / Radio / Select） |
| `--s-color-border-cell-range`          | `var(--s-primary-color-text)`  | `var(--s-primary-color-text)`  | 单元格框选外围边框与焦点锚点边框                           |
| `--s-color-text`                       | `rgba(0, 0, 0, 0.88)`          | `rgba(255, 255, 255, 0.88)`    | 主文本（表头、表体、页脚、汇总）                           |
| `--s-color-text-secondary`             | `rgba(0, 0, 0, 0.65)`          | `rgba(255, 255, 255, 0.68)`    | 次级文本                                                   |
| `--s-color-text-tertiary`              | `rgba(0, 0, 0, 0.56)`          | `rgba(255, 255, 255, 0.56)`    | 辅助文本（空状态、分组计数、展开触发器），白底 4.8:1       |
| `--s-color-text-quaternary`            | `var(--s-color-text-tertiary)` | `var(--s-color-text-tertiary)` | 占位与禁用文本                                             |
| `--s-color-text-icon`                  | `#bfbfbf`                      | `#8c8c8c`                      | 控件内部图标（勾选框对勾、下拉箭头、清空按钮）             |
| `--s-color-icon-action`                | `#8c8c8c`                      | `#8c8c8c`                      | 表头功能图标（过滤 / 搜索 / 列菜单 / 选择列下拉），≥ 3:1   |
| `--s-color-text-inverse`               | `#fff`                         | `#fff`                         | 实心按钮 / 校验气泡反色文本                                |
| `--s-color-sort-icon` / `-hover`       | `#a6a6a6` / `#595959`          | `#8c8c8c` / `#d9d9d9`          | 排序图标默认与悬停色                                       |
| `--s-color-bg-hover` / `-active`       | `0.04` / `0.08` 黑透           | `0.08` / `0.14` 白透           | 控件交互底色                                               |
| `--s-color-scrollbar-thumb` / `-hover` | `0.18` / `0.32` 黑透           | `0.20` / `0.34` 白透           | 细雅滚动条滑块色                                           |

### 阴影、圆角、尺寸、动效与层级

| CSS Variable                                                                 | 默认值                                             | 说明                                    |
| ---------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------- |
| `--s-color-shadow-fixed`                                                     | Light `rgba(0,0,0,0.08)` / Dark `rgba(0,0,0,0.36)` | 固定列滚动边缘柔和渐变阴影              |
| `--s-shadow-dropdown` / `--s-shadow-menu` / `--s-shadow-elevated`            | 两层轻阴影（暗色加深）                             | 浮层、右键菜单与提示气泡阴影            |
| `--s-radius-sm` / `-md` / `-lg`                                              | `4px` / `6px` / `8px`                              | 控件与面板圆角阶梯                      |
| `--s-table-radius`                                                           | `var(--s-radius-lg)`                               | `bordered` 外框圆角及无边框表头顶角圆角 |
| `--s-control-height-sm` / `-md` / `-lg`                                      | `24px` / `32px` / `40px`                           | 内置控件高度阶梯                        |
| `--s-focus-ring-width` / `-offset`                                           | `2px` / `2px`                                      | 无障碍键盘焦点环尺寸                    |
| `--s-duration-fast` / `-normal`                                              | `0.1s` / `0.2s`                                    | 微交互与面板开合时长                    |
| `--s-ease-out` / `-in-out` / `-out-quint`                                    | 缓动曲线                                           | 过渡与浮层入场曲线                      |
| `--s-z-index-cell-fixed` / `-header` / `-resizer` / `-loading` / `-dropdown` | `2` / `10` / `15` / `20` / `30`                    | 分层堆叠上下文                          |

## 局部主题与隔离

将 CSS Variables 覆盖在 `.s-table` 类或任意外层容器上即可实现实例级定制，不会污染同页其他表格：

```vue
<template>
  <STable class="finance-table" :columns="columns" :data-source="dataSource" />
</template>

<style scoped>
.finance-table {
  --s-primary-color: #0f766e;
  --s-color-bg-header: #f0fdfa;
  --s-color-bg-row-selected: #ccfbf1;
  --s-color-border: #99f6e4;
}
</style>
```

<demo vue="../../demos/s-table/theme.vue" />

### 多实例主题隔离

<demo vue="../../demos/s-table/theme-isolation.vue" />

### 主题预设

<demo vue="../../demos/s-table/theme-presets.vue" />

### 浮层主题继承

打开筛选、搜索、选择列菜单、分页 Select 与右键菜单时，Teleport 节点自动继承触发实例的主题变量：

<demo vue="../../demos/s-table/theme-overlays.vue" />

### 主题模式（Dark Mode）

在表格祖先节点挂载 `data-theme="dark"` 或 `.dark` 即可切换暗黑模式：

<demo vue="../../demos/s-table/theme-mode.vue" />

## 语义化 Styles 与 Classes

`styles` 与 `classes` 提供 8 个稳定结构定制入口：

| Key               | 目标元素            | 推荐用途       |
| ----------------- | ------------------- | -------------- |
| `header`          | `<thead>`           | 整体表头样式   |
| `body`            | `<tbody>`           | 整体表体样式   |
| `footer`          | Footer 容器         | 通用页脚布局   |
| `summary`         | `<tfoot>`           | 汇总区域样式   |
| `headerCell`      | 每个 `<th>`         | 表头单元格     |
| `headerCellTitle` | 表头标题容器        | 标题文本与布局 |
| `bodyCell`        | 每个数据 `<td>`     | 表体单元格     |
| `summaryCell`     | 每个 Summary `<td>` | 汇总单元格     |

```ts
const classes: STableClasses = {
  header: 'report-header',
  bodyCell: 'report-cell',
};

const styles: STableStyles = {
  headerCell: { fontWeight: 600 },
  bodyCell: { fontVariantNumeric: 'tabular-nums' },
};
```

<demo vue="../../demos/s-table/styles-classes.vue" />

## CSS Class 稳定性约定

| Class / 入口                          | 稳定性             | 用途                                                         |
| ------------------------------------- | ------------------ | ------------------------------------------------------------ |
| `.s-table`                            | 稳定根 class       | 局部变量覆盖和实例级布局                                     |
| `.s-table-context-menu-item`          | 文档化菜单项 class | 自定义右键菜单项匹配内置外观                                 |
| `classes.*` 注入的用户 class          | 稳定 API           | 语义化结构定制                                               |
| 其他 `.s-table-*` / `.s-pagination-*` | 内部实现           | 不保证跨版本结构稳定，请勿用 `!important` 覆写定位/transform |
