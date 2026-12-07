# 单元格与整行编辑

STable 内置面向数据工作台的高性能编辑引擎，支持**单元格编辑**与**整行编辑**两种模式：

- **默认不可变模式（`updateMode: 'dataSource'`）**：提交时通过 `update:dataSource` 派发新的不可变数组，可直接配合 `v-model:data-source`。
- **O(1) 高性能补丁模式（`updateMode: 'patch'`）**：提交时写入内置 O(1) `CellPatchStore` 并仅派发 `editPatch`，**不复制完整 `dataSource` 也不重建行模型**——10 万行表格单格提交延迟由 `~433ms` 降至 **`< 0.1ms`**。
- **零抖动与防裁切视觉反馈**：编辑态单元格自动收窄内边距以对齐展示态行高（Zero CLS）；校验失败气泡通过 `@floating-ui/vue` 挂载到表格根节点并自动翻转，永不被虚拟行 `contain: layout` 或 `ellipsis` 列裁切。

<demo vue="../../demos/s-table/editing.vue" />

## 配置可编辑列

列设置 `editable: true`（或 `(record, index) => boolean` 按行判定）后启用编辑；`editableTrigger` 可按列覆盖表格级 `editConfig.trigger`（支持 `'click'` / `'dblclick'` / `'manual'`）。内置编辑器支持 `'text'`、`'number'`、`'checkbox'`。

```ts
const columns: STableColumn<Order>[] = [
  {
    accessorKey: 'amount',
    header: '金额',
    editable: true,
    editor: 'number',
    valueParser: (value) => Number(value),
  },
];
```

- `valueParser`：用户输入写入草稿前的类型转换。
- `valueSetter`：配合 `accessorFn` 或深层嵌套结构的不可变写回。
- 整行模式（`editConfig.mode = 'row'`）会一次性激活并收集该行所有可编辑列。

## 自定义编辑器

当内置控件无法满足下拉选择、日期选择或业务弹窗时，通过 `#cellEditor` 插槽替换输入控件。草稿状态、异步校验和提交流程仍由表格统一管理，只需按 `columnId` 分发并调用作用域提供的 `setValue`、`commit`、`cancel`：

<demo vue="../../demos/s-table/editing-custom-editor.vue" />

## 校验与生命周期

`editConfig.validate(values, record, rowIndex)` 支持同步或异步返回：

- 返回 `true` / `undefined`：校验通过并进入提交；
- 返回 `false` 或错误提示字符串：阻止提交、保留草稿，并在编辑器旁弹出无障碍错误气泡（`role="alert"`），同时派发 `editValidateError`。

完整生命周期事件：`editStart` → `editChange` → `editCommit` / `editCancel` / `editValidateError`（`patch` 模式下额外派发 `editPatch`）。

## 电子表格键盘流与批量粘贴

聚焦可编辑单元格（且非 `trigger: 'manual'`）时支持完整电子表格快捷键：

| 操作                 | 快捷键                     | 行为说明                                                                                   |
| -------------------- | -------------------------- | ------------------------------------------------------------------------------------------ |
| 进入编辑（保留原值） | `F2` / `Enter`             | 激活当前单元格编辑器并保留当前值                                                           |
| 直接覆写编辑         | 任意可见字符               | 以键入字符作为初始草稿直接进入编辑                                                         |
| 批量清空             | `Delete` / `Backspace`     | 清空当前焦点格或框选区域内所有可编辑单元格                                                 |
| 提交并纵向移动       | `Enter` / `Shift + Enter`  | 提交当前格并移至下 / 上一行同列                                                            |
| 提交并横向跳格       | `Tab` / `Shift + Tab`      | 提交当前格并跳至下 / 上一个可编辑列                                                        |
| 取消编辑             | `Escape`                   | 放弃草稿并自动还原单元格焦点                                                               |
| 整行快速选中         | 点击 / 拖拽序号列（`seq`） | 选中整行（或连续多行）全部业务列，配合 `Ctrl/Cmd + C / V` 实现类 Handsontable 整行复制粘贴 |
| 批量粘贴             | `Ctrl / Cmd + V`           | 解析 Excel / TSV 矩阵单事务写入；复制单行粘贴到多行选区时按行平铺填充，并自动高亮粘贴区域  |

也可通过实例方法 `pasteCellRange(text?)` 命令式触发粘贴（不传参数时优先读取系统剪贴板，权限受限时自动回退到同表最近一次复制内容），便于在 `#contextMenu` 中提供右键「复制 / 粘贴」菜单项：

<demo vue="../../demos/s-table/editing-copy-paste.vue" />

## O(1) Patch 提交与脏数据管理

针对万级以上数据或远程行 Store，推荐启用 `updateMode: 'patch'`：

```ts
const editConfig: STableEditConfig<Invoice> = {
  updateMode: 'patch',
  trigger: 'dblclick',
};

function handleEditPatch(patch: STableEditPatch<Invoice>) {
  // 按 rowKey + revision 增量同步到业务 Store，无需替换整个 dataSource
  invoiceStore.applyPatch(patch.rowKey, patch.values, patch.revision);
}
```

- **脏单元格角标**：产生未持久化修改的单元格会在右上角显示琥珀色三角标记（由 `--s-color-dirty-indicator` 控制，不与焦点环或框选边线冲突）。
- **全链路数据一致**：`getRowByKey`、`getAllData`、`getCurrentPageData`、框选复制与 CSV/Excel 导出均自动合并最新补丁值。
- **批量读写 API**：可通过实例方法 `getDirtyChanges()` 读取全部脏行、`clearDirtyChanges(rowKeys?)` 清理脏标记、或调用 `applyCellPatches(patches)` 以 O(1) 方式批量写入展示值。

<demo vue="../../demos/s-table/editing-validation-patch.vue" />

## 受控状态与虚拟滚动联动

- 使用 `v-model:editing` 可将编辑草稿交由外部表单或状态管理库接管；实例方法涵盖 `startCellEdit`、`startRowEdit`、`setEditValue`、`commitEdit`、`cancelEdit`。
- 虚拟滚动场景下如需命令式打开远端行编辑，请先调用 `scrollToRow(rowKey)`，在下一帧行挂载后再调用 `startCellEdit` / `startRowEdit`（行不存在时 `scrollToRow` 返回 `false`）。
