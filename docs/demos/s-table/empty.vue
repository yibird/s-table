<script setup lang="ts">
import { shallowRef } from 'vue';
import STable, { type STableColumn } from '../../../packages/vue/src';

const actionText = shallowRef('尚未执行操作');

const handleCreate = () => {
  actionText.value = '已触发「新增数据」操作';
};

type UserRecord = {
  id: number;
  name: string;
  age: number;
};

const columns: STableColumn<UserRecord>[] = [
  { id: 'id', accessorKey: 'id', header: 'ID', width: 100 },
  { id: 'name', accessorKey: 'name', header: '姓名' },
  { id: 'age', accessorKey: 'age', header: '年龄' },
];
</script>

<template>
  <div style="display: grid; gap: 20px">
    <div style="padding: 16px; border: 1px dashed var(--s-color-border); border-radius: 12px">
      <p style="margin: 0 0 12px; font-weight: 600">默认空状态</p>
      <STable :columns="columns" :data-source="[]" />
    </div>

    <div style="padding: 16px; border: 1px dashed var(--s-color-border); border-radius: 12px">
      <p style="margin: 0 0 12px; font-weight: 600">自定义空状态</p>
      <STable :columns="columns" :data-source="[]">
        <template #empty>
          <div
            style="
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 8px;
              padding: 16px 0;
            "
          >
            <div
              style="
                width: 40px;
                height: 40px;
                border-radius: 50%;
                background: color-mix(in srgb, var(--s-primary-color) 12%, var(--s-color-bg-cell));
                color: var(--demo-primary-strong);
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 700;
              "
            >
              !
            </div>
            <div style="color: var(--s-color-text-secondary); font-weight: 500">
              当前没有可展示的数据
            </div>
            <div style="color: var(--s-color-text-tertiary); font-size: 12px">
              你可以调整筛选条件后重新查看
            </div>
            <button
              type="button"
              style="
                margin-top: 4px;
                padding: 4px 12px;
                border: 1px solid var(--s-primary-color);
                border-radius: 4px;
                background: var(--s-primary-color);
                color: #fff;
                cursor: pointer;
              "
              @click="handleCreate"
            >
              新增数据
            </button>
            <div style="color: var(--s-color-text-tertiary); font-size: 12px">{{ actionText }}</div>
          </div>
        </template>
      </STable>
    </div>
  </div>
</template>
