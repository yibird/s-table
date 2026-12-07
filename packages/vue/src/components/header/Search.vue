<template>
  <Popup
    ref="popupRef"
    trigger-class="s-table-search-trigger-wrapper"
    popup-class="s-table-search-dropdown"
    :popup-id="dropdownId"
    role="dialog"
    :aria-label="`${locale.accessibility.searchColumn}: ${columnId}`"
    :get-container="getPopupContainer"
    initial-focus-selector="input"
    stop-click
    @before-open="syncLocalValue"
  >
    <template #trigger="{ open, toggle }">
      <button
        type="button"
        class="s-table-search-trigger"
        :class="{ 's-table-search-trigger-active': isActive }"
        :aria-label="`${locale.accessibility.searchColumn}: ${columnId}`"
        :aria-expanded="open"
        :aria-controls="dropdownId"
        aria-haspopup="dialog"
        @click.stop="toggle()"
      >
        <SearchIcon :size="16" />
      </button>
    </template>

    <div class="s-table-search-dropdown-content">
      <Input
        v-model="localValue"
        size="middle"
        allow-clear
        input-class="s-table-search-input"
        clear-class="s-table-search-clear"
        :clear-label="locale.accessibility.clearSearch"
        :placeholder="resolvedPlaceholder"
        @press-enter="handleConfirm"
      />
    </div>
    <div class="s-table-search-dropdown-footer">
      <Button
        size="small"
        class="s-table-search-dropdown-btn s-table-search-dropdown-btn-reset"
        @click="handleReset"
      >
        {{ locale.search.reset }}
      </Button>
      <Button
        size="small"
        type="primary"
        class="s-table-search-dropdown-btn s-table-search-dropdown-btn-confirm"
        @click="handleConfirm"
      >
        {{ locale.search.confirm }}
      </Button>
    </div>
  </Popup>
</template>

<script lang="ts" setup>
import { computed, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { useLocales } from '../../locales/useLocales';
import { injectTablePresentationContext } from '../../context/table';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Popup } from '../../ui/popup';
import { SearchIcon } from '../icon';

const locale = useLocales();

const props = withDefaults(
  defineProps<{
    columnId: string;
    searchValue?: string;
    placeholder?: string;
    onConfirm?: (value: string) => void;
    onReset?: () => void;
  }>(),
  {
    searchValue: '',
    placeholder: '',
  }
);

const popupRef = useTemplateRef<InstanceType<typeof Popup>>('popupRef');
const dropdownId = `s-table-search-${useId()}`;
const { getPopupContainer } = injectTablePresentationContext();

const localValue = shallowRef(props.searchValue);
const resolvedPlaceholder = computed(() => props.placeholder || locale.value.search.placeholder);
watch(
  () => props.searchValue,
  (v) => {
    localValue.value = v;
  }
);
const isActive = computed(() => Boolean(props.searchValue));

const syncLocalValue = () => {
  localValue.value = props.searchValue;
};
const handleConfirm = () => {
  props.onConfirm?.(localValue.value);
  popupRef.value?.close(true);
};
const handleReset = () => {
  localValue.value = '';
  props.onReset?.();
  popupRef.value?.close(true);
};
</script>
