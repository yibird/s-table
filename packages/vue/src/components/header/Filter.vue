<template>
  <Popup
    ref="popupRef"
    :open="controlledOpen"
    trigger-class="s-table-filter-trigger-wrapper"
    popup-class="s-table-filter-dropdown"
    :popup-id="dropdownId"
    role="dialog"
    :aria-label="`${locale.accessibility.filterColumn}: ${columnId}`"
    :get-container="getPopupContainer"
    initial-focus-selector='[role="checkbox"][tabindex], [role="menuitemradio"][tabindex], input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    @open-change="(open) => onFilterDropdownOpenChange(columnId, open)"
    @before-open="syncLocalValues"
  >
    <template #trigger="{ open, toggle }">
      <button
        type="button"
        :class="['s-table-filter-trigger', { 's-table-filter-trigger-active': isActive }]"
        :aria-label="`${locale.accessibility.filterColumn}: ${columnId}`"
        :aria-expanded="open"
        :aria-controls="dropdownId"
        aria-haspopup="dialog"
        @click.stop="toggle()"
      >
        <RenderVNode v-if="filterIcon !== undefined" :value="filterIcon" />
        <FilterIcon v-else />
      </button>
    </template>

    <template #default="{ close }">
      <div
        v-if="filterMode === 'custom'"
        class="s-table-filter-dropdown-content s-table-filter-dropdown-custom"
      >
        <slot
          name="custom"
          :selected-keys="localValues"
          :set-selected-keys="setSelectedKeys"
          :confirm="handleConfirm"
          :reset="handleReset"
          :close="close"
        />
      </div>
      <template v-else>
        <div class="s-table-filter-dropdown-menu">
          <component
            :is="effectiveMultiple ? Checkbox : Radio"
            v-for="item in renderFilterOptions"
            :key="item.key"
            class="s-table-filter-dropdown-menu-item"
            :class="{
              's-table-filter-dropdown-menu-item-selected': isChecked(item.option.value),
            }"
            :style="
              item.depth > 0 ? { paddingInlineStart: `${item.depth * 16 + 10}px` } : undefined
            "
            :model-value="effectiveMultiple ? isChecked(item.option.value) : selectedValue"
            :value="effectiveMultiple ? undefined : item.option.value"
            :allow-uncheck="effectiveMultiple ? undefined : true"
            @update:model-value="(next: unknown) => handleItemUpdate(item.option.value, next)"
          >
            {{ item.option.text }}
          </component>
        </div>
        <div class="s-table-filter-dropdown-footer">
          <Button
            size="small"
            class="s-table-filter-dropdown-btn s-table-filter-dropdown-btn-reset"
            @click="handleReset"
          >
            {{ locale.filter.reset }}
          </Button>
          <Button
            v-if="effectiveMultiple"
            size="small"
            type="primary"
            class="s-table-filter-dropdown-btn s-table-filter-dropdown-btn-confirm"
            @click="handleConfirm"
          >
            {{ locale.filter.confirm }}
          </Button>
        </div>
      </template>
    </template>
  </Popup>
</template>

<script lang="ts" setup>
import { computed, shallowRef, useId, useTemplateRef, watch, type VNodeChild } from 'vue';
import type { STableFilterMode, STableFilterOption } from '../../types';
import { useLocales } from '../../locales/useLocales';
import { injectTableHeaderContext, injectTablePresentationContext } from '../../context/table';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { Popup } from '../../ui/popup';
import { Radio } from '../../ui/radio';
import { RenderVNode } from '../../ui/render-vnode';
import { FilterIcon } from '../icon';

const locale = useLocales();
type FilterValue = string | number | boolean;

interface FilterCustomSlotContext {
  selectedKeys: FilterValue[];
  setSelectedKeys: (values: FilterValue[]) => void;
  confirm: () => void;
  reset: () => void;
  close: (restoreFocus?: boolean) => void;
}

const props = withDefaults(
  defineProps<{
    columnId: string;
    filters?: STableFilterOption[];
    filteredValues?: FilterValue[];
    filterMode?: STableFilterMode;
    filterMultiple?: boolean;
    filterIcon?: VNodeChild;
    filterDropdownOpen?: boolean;
    onConfirm?: (values: FilterValue[]) => void;
    onReset?: () => void;
  }>(),
  {
    filteredValues: () => [],
    filters: () => [],
    filterMode: 'checkbox',
    filterMultiple: true,
    filterDropdownOpen: undefined,
  }
);

defineSlots<{
  custom?: (scope: FilterCustomSlotContext) => unknown;
}>();

const popupRef = useTemplateRef<InstanceType<typeof Popup>>('popupRef');
const dropdownId = `s-table-filter-${useId()}`;
const { getPopupContainer } = injectTablePresentationContext();
const { filterDropdownOpenKeys, onFilterDropdownOpenChange } = injectTableHeaderContext();

const controlledOpen = computed<boolean | undefined>(() => {
  if (props.filterDropdownOpen !== undefined) return props.filterDropdownOpen;
  const keys = filterDropdownOpenKeys.value;
  return keys ? keys.includes(props.columnId) : undefined;
});

const localValues = shallowRef<FilterValue[]>([...props.filteredValues]);

watch(
  () => props.filteredValues,
  (next, prev) => {
    if (
      prev &&
      next.length === prev.length &&
      next.every((value, index) => Object.is(value, prev[index]))
    ) {
      return;
    }
    localValues.value = [...next];
  }
);

const isActive = computed(() => props.filteredValues.length > 0);
const localValueSet = computed(() => new Set(localValues.value));
const selectedValue = computed<FilterValue | undefined>(() => localValues.value[0]);
const effectiveMultiple = computed(() => props.filterMode === 'checkbox' && props.filterMultiple);

interface RenderFilterOption {
  key: string;
  option: STableFilterOption;
  depth: number;
}

const renderFilterOptions = computed<RenderFilterOption[]>(() => {
  const result: RenderFilterOption[] = [];
  const walk = (options: readonly STableFilterOption[], depth: number, parentPath: string) => {
    for (let index = 0; index < options.length; index++) {
      const option = options[index]!;
      const path = `${parentPath}${index}:${typeof option.value}:${String(option.value)}`;
      result.push({ key: path, option, depth });
      if (option.children?.length) walk(option.children, depth + 1, `${path}/`);
    }
  };
  walk(props.filters, 0, '');
  return result;
});

const isChecked = (value: FilterValue): boolean => localValueSet.value.has(value);
const syncLocalValues = () => {
  localValues.value = [...props.filteredValues];
};

const handleItemUpdate = (value: FilterValue, next?: unknown) => {
  if (effectiveMultiple.value) {
    localValues.value = localValueSet.value.has(value)
      ? localValues.value.filter((v) => v !== value)
      : [...localValues.value, value];
    return;
  }
  if (next === undefined) {
    localValues.value = [];
    props.onReset?.();
  } else {
    localValues.value = [value];
    props.onConfirm?.([value]);
  }
  popupRef.value?.close(true);
};

const handleConfirm = () => {
  props.onConfirm?.([...localValues.value]);
  popupRef.value?.close(true);
};

const setSelectedKeys = (values: FilterValue[]) => {
  localValues.value = [...values];
};

const handleReset = () => {
  localValues.value = [];
  props.onReset?.();
  popupRef.value?.close(true);
};
</script>
