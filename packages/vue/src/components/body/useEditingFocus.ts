import { computed, onMounted, watch, type Ref } from 'vue';
import type { VirtualItem } from '@tanstack/vue-virtual';
import type { BodyEditingTarget } from '../../types';
import { encodeRowKey, escapeCssAttributeValue } from '../../utils';

type UseEditingFocusOptions = {
  getEditingTarget: () => BodyEditingTarget | null;
  getVirtualItems: () => VirtualItem[];
  tbodyRef: Readonly<Ref<HTMLTableSectionElement | null>>;
};

/**
 * 编辑焦点管理：仅在编辑目标变化或虚拟窗口切换后把焦点交给当前编辑单元格内的
 * 第一个可聚焦控件，避免敲字更新草稿时反复触发聚焦或重置光标位置。
 */
export const useEditingFocus = ({
  getEditingTarget,
  getVirtualItems,
  tbodyRef,
}: UseEditingFocusOptions) => {
  const editingFocusKey = computed(() => {
    const editing = getEditingTarget();
    if (!editing) return '';
    const items = getVirtualItems();
    const first = items[0]?.key ?? '';
    const last = items[items.length - 1]?.key ?? '';
    return `${encodeRowKey(editing.rowKey)}:${editing.columnId ?? '*'}:${String(first)}:${String(last)}`;
  });

  const focusActiveEditor = () => {
    const editing = getEditingTarget();
    const body = tbodyRef.value;
    if (!editing || !body) return;
    const rowId = escapeCssAttributeValue(encodeRowKey(editing.rowKey));
    const columnSelector = editing.columnId
      ? `[data-column-id="${escapeCssAttributeValue(editing.columnId)}"]`
      : '[data-column-id]';
    const cell = body.querySelector<HTMLTableCellElement>(
      `td[data-row-id="${rowId}"]${columnSelector}`
    );
    const target = cell?.querySelector<HTMLElement>(
      'input:not([disabled]),textarea:not([disabled]),select:not([disabled]),button:not([disabled]),[tabindex]:not([tabindex="-1"])'
    );
    if (!target || tbodyRef.value?.ownerDocument.activeElement === target) return;
    target.focus();
    if (target instanceof HTMLInputElement && target.type !== 'checkbox') target.select();
  };

  watch(editingFocusKey, focusActiveEditor, { immediate: true, flush: 'post' });

  onMounted(focusActiveEditor);
};
