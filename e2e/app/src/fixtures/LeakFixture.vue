<script setup lang="ts">
import { ref } from 'vue';
import STable from '../../../../packages/vue/src';
import type { STableColumn } from '../../../../packages/vue/src';

interface Row {
  id: number;
  name: string;
}

const columns: STableColumn<Row>[] = [
  { id: 'id', accessorKey: 'id', header: 'ID', width: 80 },
  { id: 'name', accessorKey: 'name', header: 'Name' },
];

const createRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, index) => ({ id: index + 1, name: `User ${index + 1}` }));

// 每次回到未挂载态代表一个完整周期，堆基线和终点都不包含表格实例。
const mounted = ref(false);
const cycle = ref(0);
const toggle = () => {
  mounted.value = !mounted.value;
  if (!mounted.value) cycle.value++;
};
</script>

<template>
  <main class="leak-fixture">
    <button type="button" data-testid="toggle-table" @click="toggle">Toggle table</button>
    <p data-testid="cycle-count">cycle:{{ cycle }}</p>
    <div v-if="mounted" data-testid="leak-table">
      <STable
        row-key="id"
        :columns="columns"
        :data-source="createRows(200)"
        :row-selection="{ type: 'checkbox' }"
        :virtual="true"
      />
    </div>
  </main>
</template>
