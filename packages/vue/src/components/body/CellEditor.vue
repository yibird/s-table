<template>
  <span ref="wrapperRef" class="s-table-cell-editor-wrap">
    <slot
      name="editor"
      :record="record"
      :row-key="rowKey"
      :row-index="rowIndex"
      :column="rawColumn!"
      :column-id="columnId"
      :value="draftValue"
      :set-value="setValue"
      :commit="commit"
      :cancel="cancel"
    >
      <input
        class="s-table-cell-editor"
        :class="{ 's-table-cell-editor-invalid': Boolean(errorMessage) }"
        :type="editorType === 'number' ? 'number' : editorType === 'checkbox' ? 'checkbox' : 'text'"
        :checked="editorType === 'checkbox' ? Boolean(draftValue) : undefined"
        :value="editorType === 'checkbox' ? undefined : (draftValue ?? '')"
        :aria-invalid="Boolean(errorMessage) || undefined"
        @input="handleInput"
        @keydown.enter.prevent="handleEnter"
        @keydown.tab.prevent="handleTab"
        @keydown.esc.prevent="cancelAndFocus"
        @blur="handleEditorBlur"
      />
    </slot>
    <Teleport v-if="teleportTarget" :to="teleportTarget">
      <div
        v-if="errorMessage"
        ref="errorRef"
        class="s-table-cell-editor-error"
        :style="floatingStyles"
        role="alert"
      >
        {{ errorMessage }}
      </div>
    </Teleport>
    <div v-else-if="errorMessage" class="s-table-cell-editor-error" role="alert">
      {{ errorMessage }}
    </div>
  </span>
</template>

<script lang="ts" setup generic="TData extends RowData = RowData">
import { computed, inject, nextTick, ref, useTemplateRef } from 'vue';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/vue';
import type { RowData } from '@tanstack/vue-table';
import { TablePresentationContextKey } from '../../context/table';
import type {
  BodyEditorNavigateDirection,
  STableCellEditorSlotContext,
  STableColumn,
  STableRowKey,
} from '../../types';

/**
 * 轻量按需挂载的单元格编辑器：
 * - 仅在目标单元格激活编辑态时挂载（全表通常同时只有 1 个实例），展示态零开销；
 * - 独立读取草稿值与校验错误，击键期间只重渲染本组件，绝不触发 Body 全表重算；
 * - 校验气泡经 Floating UI + Teleport(.s-table) 定位，永不被虚拟行 contain:layout 或
 *   ellipsis overflow:hidden 裁切，同时保留实例主题变量继承。
 */
const props = defineProps<{
  record: TData;
  rowKey: STableRowKey;
  rowIndex: number;
  columnId: string;
  rawColumn?: STableColumn<TData>;
  editorType: 'text' | 'number' | 'checkbox';
  commitOnBlur?: boolean;
  getDraftValue: (columnId: string) => unknown;
  getValidationError: (rowKey: STableRowKey, columnId: string) => string | undefined;
  onSetValue: (columnId: string, value: unknown) => void;
  onCommit: () => Promise<boolean>;
  onCancel: () => void;
  onNavigateAfterCommit?: (
    rowIndex: number,
    columnId: string,
    direction: BodyEditorNavigateDirection
  ) => void;
}>();

defineSlots<{
  editor?: (scope: STableCellEditorSlotContext<TData>) => unknown;
}>();

const presentation = inject(TablePresentationContextKey, undefined);
const wrapperRef = ref<HTMLSpanElement | null>(null);
const errorRef = useTemplateRef<HTMLElement>('errorRef');
const draftValue = computed(() => props.getDraftValue(props.columnId));
const errorMessage = computed(() => props.getValidationError(props.rowKey, props.columnId));
const hasError = computed(() => Boolean(errorMessage.value));
const teleportTarget = computed<HTMLElement | null>(() => {
  const root = presentation?.tableRootRef?.value;
  return root?.isConnected ? root : null;
});

const { floatingStyles } = useFloating(wrapperRef, errorRef, {
  open: hasError,
  placement: 'bottom-start',
  strategy: 'fixed',
  whileElementsMounted: autoUpdate,
  middleware: [offset(4), flip(), shift({ padding: 8 })],
});

const setValue = (value: unknown) => props.onSetValue(props.columnId, value);
const commit = () => props.onCommit();
const cancel = () => props.onCancel();

const focusHostCell = () => {
  const hostCell = wrapperRef.value?.closest<HTMLElement>('td[tabindex]');
  nextTick(() => hostCell?.focus());
};

const handleEnter = (event: KeyboardEvent) => {
  const direction: BodyEditorNavigateDirection = event.shiftKey ? 'up' : 'down';
  const hostCell = wrapperRef.value?.closest<HTMLElement>('td[tabindex]');
  commit()
    .then((committed) => {
      if (!committed) return;
      if (props.onNavigateAfterCommit) {
        props.onNavigateAfterCommit(props.rowIndex, props.columnId, direction);
      } else {
        nextTick(() => hostCell?.focus());
      }
    })
    .catch(() => false);
};

const handleTab = (event: KeyboardEvent) => {
  const direction: BodyEditorNavigateDirection = event.shiftKey ? 'prev-editable' : 'next-editable';
  const hostCell = wrapperRef.value?.closest<HTMLElement>('td[tabindex]');
  commit()
    .then((committed) => {
      if (!committed) return;
      if (props.onNavigateAfterCommit) {
        props.onNavigateAfterCommit(props.rowIndex, props.columnId, direction);
      } else {
        nextTick(() => hostCell?.focus());
      }
    })
    .catch(() => false);
};

const cancelAndFocus = () => {
  cancel();
  focusHostCell();
};

const handleEditorBlur = () => {
  if (props.commitOnBlur) {
    commit().catch(() => false);
  }
};

const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement;
  const value =
    props.editorType === 'number'
      ? target.value === ''
        ? undefined
        : Number(target.value)
      : props.editorType === 'checkbox'
        ? target.checked
        : target.value;
  setValue(value);
};
</script>
