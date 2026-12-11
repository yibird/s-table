# 省略、Tooltip 与表头菜单

这三项都是「单元格与表头的展示增强」：超长内容省略、悬停展示完整内容、表头挂载通用操作菜单。

## 省略与 Tooltip

`ellipsis: true` 同时作用于表头与单元格；`tooltip: true` 仅在内容**真实溢出**时显示浮层，也支持字符串或返回 VNode 的函数。

`ellipsis` 不会自动生成原生 `title`——需要时通过 `customCell` / `customHeaderCell` 返回 `title` 属性自行控制。

```ts
const columns: STableColumn<User>[] = [
  {
    id: 'email',
    accessorKey: 'email',
    header: '邮箱',
    width: 220,
    ellipsis: true,
    tooltip: ({ record }) => `联系 ${record.name}：${record.email}`,
  },
];
```

`autoHeight: true` 允许内容换行撑高行；与 `ellipsis` 同时配置时省略优先。虚拟滚动下任一可见列启用 `autoHeight` 会自动切换到动态测量。

<demo vue="../../demos/s-table/columns-ellipsis-tooltip.vue" />

## 表头通用菜单

菜单触发器排在排序、筛选、搜索之后，点击不会触发表头排序；`menuPopup` 缺失时不渲染入口。

```ts
const columns = [
  {
    id: 'department',
    accessorKey: 'department',
    header: '部门',
    showMenu: true,
    menuPopup: ({ column, close }) => h('button', { onClick: close }, `复制列 ID：${column.id}`),
  },
];
```

<demo vue="../../demos/s-table/columns-header-menu.vue" />

## 综合示例

下面示例同时演示省略、Tooltip、自动行高与表头菜单的组合配置。

<demo vue="../../demos/s-table/columns-advanced.vue" />

## 接口说明

### Column 属性

| 参数         | 说明                                                        | 类型                                       | 默认值         |
| ------------ | ----------------------------------------------------------- | ------------------------------------------ | -------------- |
| `ellipsis`   | 单行超出省略（与 `autoHeight` 互斥，`ellipsis` 优先）       | `boolean`                                  | `false`        |
| `tooltip`    | 单元格超长悬停展示 Tooltip                                   | `boolean \| string \| (ctx => VNodeChild)` | `false`        |
| `autoHeight` | 自动换行并按内容撑高（虚拟滚动下自动触发动态测量）           | `boolean`                                  | `false`        |
| `showMenu`   | 表头显示通用菜单入口（需配合 `menuPopup`）                   | `boolean`                                  | `false`        |
| `menuPopup`  | 表头通用菜单面板内容                                        | `VNodeChild \| (ctx => VNodeChild)`        | -              |
| `menuIcon`   | 自定义表头菜单触发器图标                                    | `VNodeChild`                               | 内置更多图标   |

`menuPopup` 的上下文包含 `column`（当前列定义）与 `close`（关闭菜单函数）。

### 相关 CSS Token

| Token                      | 说明                                     |
| -------------------------- | ---------------------------------------- |
| `--s-color-bg-tooltip`     | Tooltip 深底表面（明暗主题均不刺眼反转） |
| `--s-color-text-tooltip`   | Tooltip 反色文本                         |
| `--s-z-index-dropdown`     | 浮层堆叠层级（默认 `30`）                |

## 注意事项

- `tooltip` 只在内容真实溢出时显示；列宽足够容纳全文时不会出现浮层，避免无意义遮挡。
- 省略与 Tooltip 组合使用时，校验错误气泡等需要完整展示的文案**不会**被省略截断——这类信息必须可读全。
- 表头菜单与排序、筛选、搜索入口共存时，触发器按「排序 → 筛选 → 搜索 → 菜单」顺序排列。
