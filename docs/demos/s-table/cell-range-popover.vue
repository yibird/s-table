<script setup lang="ts">
import { ref } from 'vue';
import STable, {
  type STableCellRangePopoverPlacement,
  type STableCellRangePopoverSlotContext,
  type STableColumn,
} from '../../../packages/vue/src';

interface SalesRow {
  id: number;
  product: string;
  region: string;
  q1: number;
  q2: number;
  q3: number;
  q4: number;
}

const dataSource: SalesRow[] = [
  { id: 1, product: '企业版', region: '华东', q1: 128000, q2: 145000, q3: 162000, q4: 198000 },
  { id: 2, product: '专业版', region: '华北', q1: 86000, q2: 92000, q3: 104000, q4: 118000 },
  { id: 3, product: '标准版', region: '华南', q1: 54000, q2: 61000, q3: 58000, q4: 73000 },
  { id: 4, product: '旗舰版', region: '西南', q1: 175000, q2: 189000, q3: 210000, q4: 245000 },
  { id: 5, product: '定制服务', region: '华东', q1: 95000, q2: 112000, q3: 108000, q4: 136000 },
  { id: 6, product: '云托管', region: '华北', q1: 68000, q2: 74000, q3: 82000, q4: 91000 },
];

const columns: STableColumn<SalesRow>[] = [
  { id: 'product', accessorKey: 'product', header: '产品线', width: 110 },
  { id: 'region', accessorKey: 'region', header: '大区', width: 80 },
  { id: 'q1', accessorKey: 'q1', header: 'Q1 (¥)', width: 110, align: 'right' },
  { id: 'q2', accessorKey: 'q2', header: 'Q2 (¥)', width: 110, align: 'right' },
  { id: 'q3', accessorKey: 'q3', header: 'Q3 (¥)', width: 110, align: 'right' },
  { id: 'q4', accessorKey: 'q4', header: 'Q4 (¥)', width: 110, align: 'right' },
];

const placement = ref<STableCellRangePopoverPlacement>('bottom-end');
const copiedHint = ref('');

const summarize = (scope: STableCellRangePopoverSlotContext<SalesRow>) => {
  const nums = scope.cells
    .map((cell) => (typeof cell.value === 'number' ? cell.value : Number.NaN))
    .filter((value) => Number.isFinite(value));
  const sum = nums.reduce((acc, cur) => acc + cur, 0);
  return {
    count: scope.cells.length,
    numericCount: nums.length,
    sum,
    avg: nums.length > 0 ? sum / nums.length : 0,
    min: nums.length > 0 ? Math.min(...nums) : 0,
    max: nums.length > 0 ? Math.max(...nums) : 0,
  };
};

const formatNum = (value: number) => value.toLocaleString('zh-CN', { maximumFractionDigits: 2 });

const copyValue = async (label: string, value: number) => {
  await navigator.clipboard?.writeText?.(String(value));
  copiedHint.value = `已复制${label}：${formatNum(value)}`;
  setTimeout(() => {
    copiedHint.value = '';
  }, 1500);
};
</script>

<template>
  <div class="popover-toolbar">
    <span>拖拽框选 2 个及以上单元格自动弹出统计层；定位方向：</span>
    <label v-for="pos in ['bottom-end', 'top-end', 'top', 'right'] as const" :key="pos">
      <input v-model="placement" type="radio" :value="pos" />
      {{ pos }}
    </label>
    <span v-if="copiedHint" class="copied-hint">{{ copiedHint }}</span>
  </div>

  <STable
    bordered
    row-key="id"
    :columns="columns"
    :data-source="dataSource"
    :cell-range-selection="{ popover: { placement, offset: 8, minCells: 2 } }"
  >
    <template #cellRangePopover="scope">
      <div class="range-popover-card">
        <span class="range-popover-item">
          计数 <strong>{{ summarize(scope).count }}</strong>
        </span>
        <template v-if="summarize(scope).numericCount > 0">
          <button
            type="button"
            class="range-popover-btn"
            @click="copyValue('合计', summarize(scope).sum)"
          >
            合计 <strong>{{ formatNum(summarize(scope).sum) }}</strong>
          </button>
          <button
            type="button"
            class="range-popover-btn"
            @click="copyValue('平均值', summarize(scope).avg)"
          >
            均值 <strong>{{ formatNum(summarize(scope).avg) }}</strong>
          </button>
          <span class="range-popover-item">
            范围
            <strong>
              {{ formatNum(summarize(scope).min) }} ~ {{ formatNum(summarize(scope).max) }}
            </strong>
          </span>
        </template>
        <button type="button" class="range-popover-close" aria-label="关闭" @click="scope.close()">
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M3 3l6 6M9 3L3 9" />
          </svg>
        </button>
      </div>
    </template>
  </STable>
</template>

<style scoped>
.popover-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 12px;
  font-size: 13px;
}

.popover-toolbar label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.copied-hint {
  color: var(--s-primary-color, #1677ff);
  font-weight: 500;
}

.range-popover-card {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  line-height: 20px;
  color: var(--s-color-text-secondary, #595959);
  font-variant-numeric: tabular-nums;
}

.range-popover-card strong {
  color: var(--s-color-text, #262626);
  font-weight: 600;
}

.range-popover-item,
.range-popover-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.range-popover-btn,
.range-popover-close {
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
}

.range-popover-btn:hover,
.range-popover-close:hover {
  background-color: var(--s-color-bg-hover, rgba(0, 0, 0, 0.04));
}

.range-popover-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
}

.range-popover-close svg {
  display: block;
}
</style>
