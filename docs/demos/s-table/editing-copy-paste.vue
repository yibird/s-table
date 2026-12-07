<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import STable, { type STableColumn, type STableInstance } from '../../../packages/vue/src';

interface PlanRow {
  id: string;
  product: string;
  region: string;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
}

const dataSource = shallowRef<PlanRow[]>([
  { id: 'P-101', product: '企业版', region: '华东', q1: 120, q2: 145, q3: 160, q4: 195 },
  { id: 'P-102', product: '专业版', region: '华北', q1: 86, q2: 92, q3: 104, q4: 118 },
  { id: 'P-103', product: '标准版', region: '华南', q1: 54, q2: 61, q3: 58, q4: 73 },
  { id: 'P-104', product: '待填写', region: '西南', q1: 0, q2: 0, q3: 0, q4: 0 },
  { id: 'P-105', product: '待填写', region: '西北', q1: 0, q2: 0, q3: 0, q4: 0 },
  { id: 'P-106', product: '待填写', region: '华中', q1: 0, q2: 0, q3: 0, q4: 0 },
]);

const columns: STableColumn<PlanRow>[] = [
  { id: 'id', accessorKey: 'id', header: '编号（只读）', width: 110 },
  { id: 'product', accessorKey: 'product', header: '产品线', width: 110, editable: true },
  { id: 'region', accessorKey: 'region', header: '大区', width: 90, editable: true },
  {
    id: 'q1',
    accessorKey: 'q1',
    header: 'Q1',
    width: 90,
    align: 'right',
    editable: true,
    editor: 'number',
  },
  {
    id: 'q2',
    accessorKey: 'q2',
    header: 'Q2',
    width: 90,
    align: 'right',
    editable: true,
    editor: 'number',
  },
  {
    id: 'q3',
    accessorKey: 'q3',
    header: 'Q3',
    width: 90,
    align: 'right',
    editable: true,
    editor: 'number',
  },
  {
    id: 'q4',
    accessorKey: 'q4',
    header: 'Q4',
    width: 90,
    align: 'right',
    editable: true,
    editor: 'number',
  },
];

const tableRef = ref<STableInstance<PlanRow> | null>(null);
const statusText = ref(
  '操作提示：点击左侧序号选中整行 → Ctrl/⌘+C 复制 → 点击目标行序号（或拖选 4–6 行）→ Ctrl/⌘+V 快速粘贴（只读编号自动保留）。'
);

const handleCopy = async (close: () => void) => {
  const text = await tableRef.value?.copyCellRange();
  const range = tableRef.value?.getCellRange();
  statusText.value =
    text && range
      ? `已复制行 ${range.startRow + 1}–${range.endRow + 1} 内容`
      : '请先选中单元格或整行后再复制';
  close();
};

const handlePaste = async (close: () => void) => {
  const count = await tableRef.value?.pasteCellRange();
  statusText.value = count ? `已粘贴到 ${count} 行` : '剪贴板为空或当前选区没有可编辑单元格';
  close();
};

const handleClear = (close: () => void) => {
  tableRef.value?.clearCellRange();
  close();
};
</script>

<template>
  <p class="copy-paste-tip">{{ statusText }}</p>
  <STable
    ref="tableRef"
    v-model:data-source="dataSource"
    bordered
    seq
    row-key="id"
    :columns="columns"
    :cell-range-selection="true"
  >
    <template #contextMenu="{ close }">
      <button type="button" class="s-table-context-menu-item" @click="handleCopy(close)">
        复制选中区域（Ctrl+C）
      </button>
      <button type="button" class="s-table-context-menu-item" @click="handlePaste(close)">
        粘贴到选中区域（Ctrl+V）
      </button>
      <div class="s-table-context-menu-divider" />
      <button
        type="button"
        class="s-table-context-menu-item s-table-context-menu-item-danger"
        @click="handleClear(close)"
      >
        清空选区
      </button>
    </template>
  </STable>
</template>

<style scoped>
.copy-paste-tip {
  margin: 0 0 12px;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: var(--vp-c-bg-soft, #f5f5f5);
  font-size: 13px;
}
</style>
