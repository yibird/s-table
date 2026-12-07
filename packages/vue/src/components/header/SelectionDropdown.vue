<template>
  <Popup
    ref="popupRef"
    trigger-class="s-table-selection-dropdown"
    popup-class="s-table-selection-dropdown-menu"
    role="menu"
    :get-container="getPopupContainer"
    initial-focus-selector=".s-table-selection-dropdown-item"
    menu-navigation
    menu-item-selector=".s-table-selection-dropdown-item"
  >
    <template #trigger="{ open, toggle }">
      <button
        type="button"
        class="s-table-selection-dropdown-trigger"
        :class="{ 's-table-selection-dropdown-trigger-open': open }"
        :aria-label="locale.accessibility.selectionDropdown"
        :aria-expanded="open"
        aria-haspopup="menu"
        @click.stop="toggle()"
      >
        <ArrowDownIcon :size="10" />
      </button>
    </template>

    <template v-if="showDefaultActions">
      <button
        type="button"
        class="s-table-selection-dropdown-item"
        role="menuitem"
        @click="runAction(onSelectAll)"
      >
        {{ locale.selection.selectAll }}
      </button>
      <button
        type="button"
        class="s-table-selection-dropdown-item"
        role="menuitem"
        @click="runAction(onClearAll)"
      >
        {{ locale.selection.clearAll }}
      </button>
      <div class="s-table-selection-dropdown-divider" />
      <button
        type="button"
        class="s-table-selection-dropdown-item"
        role="menuitem"
        @click="runAction(onSelectOdd)"
      >
        {{ locale.selection.selectOddRows }}
      </button>
      <button
        type="button"
        class="s-table-selection-dropdown-item"
        role="menuitem"
        @click="runAction(onSelectEven)"
      >
        {{ locale.selection.selectEvenRows }}
      </button>
      <button
        type="button"
        class="s-table-selection-dropdown-item"
        role="menuitem"
        @click="runAction(onSelectCurrentPage)"
      >
        {{ locale.selection.selectCurrentPage }}
      </button>
    </template>
    <template v-if="customOptions.length > 0">
      <div v-if="showDefaultActions" class="s-table-selection-dropdown-divider" />
      <button
        v-for="option in customOptions"
        :key="option.key"
        type="button"
        class="s-table-selection-dropdown-item"
        role="menuitem"
        @click="handleCustomAction(option.key)"
      >
        <RenderVNode :value="option.text" />
      </button>
    </template>
  </Popup>
</template>

<script lang="ts" setup>
import { computed, useTemplateRef, type VNodeChild } from 'vue';
import { useLocales } from '../../locales/useLocales';
import { injectTablePresentationContext } from '../../context/table';
import { Popup } from '../../ui/popup';
import { RenderVNode } from '../../ui/render-vnode';
import { ArrowDownIcon } from '../icon';

const locale = useLocales();

const props = withDefaults(
  defineProps<{
    onSelectAll: () => void;
    onClearAll: () => void;
    onSelectOdd: () => void;
    onSelectEven: () => void;
    onSelectCurrentPage: () => void;
    customOptions?: Array<{ key: string; text: VNodeChild }>;
    showDefaultActions?: boolean;
    onCustomSelect?: (key: string) => void;
  }>(),
  {
    showDefaultActions: true,
  }
);

const customOptions = computed(() => props.customOptions ?? []);
const popupRef = useTemplateRef<InstanceType<typeof Popup>>('popupRef');
const { getPopupContainer } = injectTablePresentationContext();

const runAction = (action: () => void) => {
  popupRef.value?.close(true);
  action();
};

const handleCustomAction = (key: string) => {
  popupRef.value?.close(true);
  props.onCustomSelect?.(key);
};
</script>
