# 尺寸、边框与斑马纹

这三个属性只影响表格的视觉密度与边界，不改变数据模型与交互行为，可以任意组合。

## 边框

信息密度较高、需要强调单元格边界时启用 `bordered`。无边框是默认值，此时表头与表体之间仍保留一条主分隔线。

<demo vue="../../demos/s-table/bordered.vue" />

## 斑马纹

长列表横向阅读困难时可启用 `striped`。偶数行使用独立的背景变量，并保留 hover 层级，不会覆盖选中态与框选高亮。

<demo vue="../../demos/s-table/striped.vue" />

## 尺寸

`size` 支持 `small`、`middle`、`large` 三档密度。紧凑后台页通常使用 `small`，默认使用 `middle`，触控或低密度页面可使用 `large`。

尺寸同时作用于行高、表头高度与内置控件（复选框、排序图标、按钮）的高度阶梯。

<demo vue="../../demos/s-table/size.vue" />

## 组合效果

三个属性互相独立。常见的「高密度只读报表」组合是 `size="small"` + `bordered` + `striped`；「低密度展示页」组合是 `size="large"` 且都不开启。

如果需要超出三档之外的密度，不要覆盖内部类名，改用 [样式与主题](./css) 中的 `--s-control-height-*` 与行高相关 Token。

## 接口说明

### STable Props

| 参数       | 说明                                     | 类型                             | 默认值     |
| ---------- | ---------------------------------------- | -------------------------------- | ---------- |
| `bordered` | 显示外框圆角与内部网格边框               | `boolean`                        | `false`    |
| `striped`  | 显示斑马纹（偶数行独立背景，保留 hover） | `boolean`                        | `false`    |
| `size`     | 表格密度尺寸，同时作用于行高与内置控件   | `'small' \| 'middle' \| 'large'` | `'middle'` |

### 相关 CSS Token

| Token                                   | 默认值                   | 说明                       |
| --------------------------------------- | ------------------------ | -------------------------- |
| `--s-table-radius`                      | `8px`                    | `bordered` 外框圆角        |
| `--s-color-border`                      | `#e8e8e8`                | 主分隔线（外框、表头底线） |
| `--s-color-border-secondary`            | `#f0f0f0`                | 内部细网格线               |
| `--s-color-bg-row-striped` / `-hover`   | `#fafafa` / `#f0f0f0`    | 斑马纹偶数行背景与 hover   |
| `--s-control-height-sm` / `-md` / `-lg` | `24px` / `32px` / `40px` | 内置控件高度阶梯           |

完整 Token 清单与暗色取值见 [样式与主题](./css)。

## 注意事项

- `striped` 与选中行背景、框选高亮共存时，优先级为「框选 > 选中 > hover > 斑马纹」，无需手动调整层级。
- 表格本身不提供独立的 `height` 属性；需要固定高度时通过 `style` 或外层 class 设置，详见 [固定表头、固定列与固定行](./fixed)。
