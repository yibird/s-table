<template>
  <Popup
    ref="popupRef"
    trigger-tag="span"
    trigger-class="s-table-header-menu"
    popup-class="s-table-header-menu-popup"
    role="menu"
    :get-container="getPopupContainer"
    menu-navigation
    stop-click
  >
    <template #trigger="{ open, toggle }">
      <button
        type="button"
        class="s-table-header-menu-trigger"
        :class="{ 's-table-header-menu-trigger-open': open }"
        :aria-expanded="open"
        :aria-label="locale.accessibility.columnMenu"
        aria-haspopup="menu"
        @click.stop="toggle()"
      >
        <RenderVNode v-if="icon !== undefined" :value="icon" />
        <MoreIcon v-else :size="14" />
      </button>
    </template>

    <RenderVNode :value="content" />
  </Popup>
</template>

<script lang="ts" setup generic="TData extends RowData = RowData">
import { computed, useTemplateRef, type VNodeChild } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import type { STableColumn, STableHeaderMenuContext } from '../../types';
import { injectTablePresentationContext } from '../../context/table';
import { useLocales } from '../../locales/useLocales';
import { Popup } from '../../ui/popup';
import { RenderVNode } from '../../ui/render-vnode';
import { MoreIcon } from '../icon';

const props = defineProps<{
  column: STableColumn<TData>;
  columnId: string;
  popup: VNodeChild | ((context: STableHeaderMenuContext<TData>) => VNodeChild);
  icon?: VNodeChild;
}>();

const locale = useLocales();
const popupRef = useTemplateRef<InstanceType<typeof Popup>>('popupRef');
const { getPopupContainer } = injectTablePresentationContext();
const close = () => popupRef.value?.close(true);

const content = computed<VNodeChild>(() =>
  typeof props.popup === 'function'
    ? props.popup({ column: props.column, columnId: props.columnId, close })
    : props.popup
);
</script>
