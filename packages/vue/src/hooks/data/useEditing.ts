import { computed, shallowRef, type Ref } from 'vue';
import type { Row, RowData, Table, TableFeatures } from '@tanstack/vue-table';
import type {
  BodyEditingTarget,
  STableCellEvent,
  STableColumn,
  STableEditConfig,
  STableEditPatch,
  STableEditingState,
  STableRowKey,
  STableTree,
} from '../../types';
import {
  applyEditingValues,
  cloneEditingState,
  isColumnEditable,
  replaceRecordInTree,
  sameEditingState,
} from '@zchengfeng/s-table-core';
import { getRowVisibleIndex } from '../../adapter/tableDisplayOrder';
import { encodeRowKey } from '../../utils';
import { useModelState } from '../common/useModelState';
import type { useCellPatchStore } from './useCellPatchStore';

type UseSTableEditingOptions<TData extends RowData> = {
  editConfig: Readonly<Ref<STableEditConfig<TData> | undefined>>;
  editing: Readonly<Ref<STableEditingState | null | undefined>>;
  defaultEditing: Readonly<Ref<STableEditingState | null | undefined>>;
  columnMap: Readonly<Ref<ReadonlyMap<string, STableColumn<TData>>>>;
  dataSource: Readonly<Ref<TData[]>>;
  tree: Readonly<Ref<STableTree<TData> | undefined>>;
  patchStore?: ReturnType<typeof useCellPatchStore<TData>>;
  getTable: () => Table<TableFeatures, TData> | undefined;
  onUpdateEditing: (editing: STableEditingState | null) => void;
  onUpdateDataSource: (dataSource: TData[]) => void;
  onStart: (editing: STableEditingState, record: TData) => void;
  onChange: (editing: STableEditingState, record: TData) => void;
  onCommit: (editing: STableEditingState, record: TData, nextRecord: TData) => void;
  onPatch: (patch: STableEditPatch<TData>) => void;
  onCancel: (editing: STableEditingState, record: TData) => void;
  onValidateError: (
    message: string | undefined,
    editing: STableEditingState,
    record: TData
  ) => void;
};

export interface BatchEditEntry {
  rowKey: STableRowKey;
  values: Record<string, unknown>;
}

const cloneEditing = cloneEditingState;

export const useEditing = <TData extends RowData>({
  editConfig,
  editing: controlledEditing,
  defaultEditing,
  columnMap,
  dataSource,
  tree,
  patchStore,
  getTable,
  onUpdateEditing,
  onUpdateDataSource,
  onStart,
  onChange,
  onCommit,
  onPatch,
  onCancel,
  onValidateError,
}: UseSTableEditingOptions<TData>) => {
  let editingRevision = 0;
  let latestCommit = 0;
  let fallbackPatchRevision = 0;

  const validationError = shallowRef<{
    rowKey: STableRowKey;
    columnId?: string;
    message: string;
  } | null>(null);

  const {
    state: editingState,
    internal: internalEditing,
    isControlled,
  } = useModelState<STableEditingState | null>({
    modelValue: controlledEditing,
    defaultValue: () => cloneEditing(defaultEditing.value ?? null),
    toInternalValue: (value) => cloneEditing(value),
    // 受控草稿以不可变替换为准（shallow 同步）；外部替换受控草稿时推进 revision，
    // 原地修改由提交完成前的快照比较兜底。
    onSync: () => {
      editingRevision++;
      validationError.value = null;
    },
  });

  /**
   * 仅在开始 / 切换 / 提交 / 取消编辑时产生新引用；
   * 敲字修改草稿值返回上一份引用，借助 Vue 3.5 computed 稳定传播机制跳过 Body 与全表行重渲染。
   */
  const editingTarget = computed<BodyEditingTarget | null>((previous) => {
    const current = editingState.value;
    if (!current) return null;
    const keys = Object.keys(current.values);
    if (
      previous &&
      previous.mode === current.mode &&
      previous.rowKey === current.rowKey &&
      previous.columnId === current.columnId &&
      previous.columnIds.size === keys.length &&
      keys.every((key) => previous.columnIds.has(key))
    ) {
      return previous;
    }
    return {
      mode: current.mode,
      rowKey: current.rowKey,
      columnId: current.columnId,
      columnIds: new Set(keys),
    };
  });

  const getRow = (key: STableRowKey): Row<TableFeatures, TData> | undefined =>
    getTable()?.getCoreRowModel().rowsById[encodeRowKey(key)];

  /** 解析行当前有效记录（命中 O(1) patch store 时返回最新补丁记录）。 */
  const resolveEffectiveRecord = (row: Row<TableFeatures, TData>): TData =>
    patchStore ? patchStore.resolveRecord(row.id, row.original) : row.original;

  const resolveEffectiveCellValue = (row: Row<TableFeatures, TData>, columnId: string): unknown =>
    patchStore
      ? patchStore.getCellValue(row.id, columnId, () => row.getValue(columnId))
      : row.getValue(columnId);

  const publishEditing = (next: STableEditingState | null) => {
    editingRevision++;
    const snapshot = cloneEditing(next);
    if (!isControlled.value) internalEditing.value = snapshot;
    onUpdateEditing(cloneEditing(snapshot));
  };

  const getEffectiveTrigger = (columnId: string): 'click' | 'dblclick' | 'manual' =>
    columnMap.value.get(columnId)?.editableTrigger ?? editConfig.value?.trigger ?? 'dblclick';

  const canEditCell = (row: Row<TableFeatures, TData>, columnId: string): boolean => {
    const rowIndex = getRowVisibleIndex(row);
    const record = resolveEffectiveRecord(row);
    if (editConfig.value?.getRowEditable?.(record, rowIndex) === false) return false;
    return isColumnEditable(columnMap.value.get(columnId), record, rowIndex);
  };

  /** 判断单元格是否允许通过电子表格快捷键（F2 / Enter / 直接输入 / Delete）触发编辑。 */
  const canKeyboardEditCell = (row: Row<TableFeatures, TData>, columnId: string): boolean => {
    if (getEffectiveTrigger(columnId) === 'manual') return false;
    return canEditCell(row, columnId);
  };

  const startEdit = (
    rowKey: STableRowKey,
    columnId?: string,
    mode = editConfig.value?.mode ?? 'cell',
    initialOverride?: { hasValue: true; value: unknown }
  ) => {
    const row = getRow(rowKey);
    if (!row) return false;
    const rowIndex = getRowVisibleIndex(row);
    const record = resolveEffectiveRecord(row);
    if (editConfig.value?.getRowEditable?.(record, rowIndex) === false) return false;

    const values: Record<string, unknown> = {};
    if (mode === 'cell') {
      const column = columnId ? columnMap.value.get(columnId) : undefined;
      if (!columnId || !isColumnEditable(column, record, rowIndex)) {
        return false;
      }
      if (initialOverride?.hasValue) {
        values[columnId] = column?.valueParser
          ? column.valueParser(initialOverride.value, record, rowIndex)
          : initialOverride.value;
      } else {
        values[columnId] = resolveEffectiveCellValue(row, columnId);
      }
    } else {
      for (const [id, column] of columnMap.value) {
        if (isColumnEditable(column, record, rowIndex)) {
          values[id] = resolveEffectiveCellValue(row, id);
        }
      }
      if (Object.keys(values).length === 0) return false;
      if (initialOverride?.hasValue && columnId && columnId in values) {
        const column = columnMap.value.get(columnId);
        values[columnId] = column?.valueParser
          ? column.valueParser(initialOverride.value, record, rowIndex)
          : initialOverride.value;
      }
    }

    validationError.value = null;
    const next: STableEditingState = { mode, rowKey, columnId, values };
    publishEditing(next);
    onStart(cloneEditing(next)!, record);
    return true;
  };

  const startCellEdit = (rowKey: STableRowKey, columnId: string) =>
    startEdit(rowKey, columnId, 'cell');
  const startCellEditWithValue = (rowKey: STableRowKey, columnId: string, initialValue: unknown) =>
    startEdit(rowKey, columnId, 'cell', { hasValue: true, value: initialValue });
  const startRowEdit = (rowKey: STableRowKey) => startEdit(rowKey, undefined, 'row');

  const getDraftValue = (columnId: string): unknown => editingState.value?.values[columnId];

  const getValidationError = (rowKey: STableRowKey, columnId: string): string | undefined => {
    const err = validationError.value;
    if (!err || err.rowKey !== rowKey) return undefined;
    if (err.columnId && err.columnId !== columnId) return undefined;
    return err.message;
  };

  const setEditValue = (columnId: string, value: unknown) => {
    const current = editingState.value;
    if (!current || !(columnId in current.values)) return;
    const row = getRow(current.rowKey);
    if (!row) return;
    const record = resolveEffectiveRecord(row);
    const column = columnMap.value.get(columnId);
    let nextValue = value;
    if (column?.valueParser) {
      nextValue = column.valueParser(value, record, getRowVisibleIndex(row));
    }
    if (validationError.value) validationError.value = null;
    if (Object.is(current.values[columnId], nextValue)) return;
    const next = { ...current, values: { ...current.values, [columnId]: nextValue } };
    publishEditing(next);
    onChange(cloneEditing(next)!, record);
  };

  const commitEdit = async (): Promise<boolean> => {
    const current = editingState.value;
    if (!current) return false;
    const row = getRow(current.rowKey);
    if (!row) return false;
    const record = resolveEffectiveRecord(row);
    const snapshot = cloneEditing(current)!;
    const revision = editingRevision;
    const commitId = ++latestCommit;
    let validation: boolean | string | undefined;
    try {
      validation = await editConfig.value?.validate?.(
        snapshot.values,
        record,
        getRowVisibleIndex(row)
      );
    } catch (cause) {
      // 校验器异常与显式校验失败都属于编辑生命周期的一部分，且只为仍然有效的事务派发事件。
      if (
        commitId !== latestCommit ||
        revision !== editingRevision ||
        !sameEditingState(editingState.value, snapshot)
      ) {
        return false;
      }
      const message = cause instanceof Error ? cause.message : String(cause);
      validationError.value = { rowKey: snapshot.rowKey, columnId: snapshot.columnId, message };
      onValidateError(message, snapshot, record);
      return false;
    }
    // 异步校验返回时编辑值或目标可能已经变化；旧事务不能覆盖新草稿，也不能关闭新编辑器。
    if (
      commitId !== latestCommit ||
      revision !== editingRevision ||
      !sameEditingState(editingState.value, snapshot)
    ) {
      return false;
    }
    if (validation === false || typeof validation === 'string') {
      const message = typeof validation === 'string' ? validation : undefined;
      if (message) {
        validationError.value = { rowKey: snapshot.rowKey, columnId: snapshot.columnId, message };
      }
      onValidateError(message, snapshot, record);
      return false;
    }

    validationError.value = null;
    const nextRecord = applyEditingValues(record, snapshot.values, (columnId) =>
      columnMap.value.get(columnId)
    );
    if (editConfig.value?.updateMode === 'patch') {
      const patch = patchStore
        ? patchStore.writePatch(row.id, snapshot.rowKey, row.original, snapshot.values, nextRecord)
        : {
            rowKey: snapshot.rowKey,
            values: { ...snapshot.values },
            previousRecord: record,
            nextRecord,
            revision: ++fallbackPatchRevision,
          };
      onPatch(patch);
    } else {
      const replaced = replaceRecordInTree(dataSource.value, row.original, nextRecord, tree.value);
      if (!replaced.found) return false;
      onUpdateDataSource(replaced.data);
    }
    onCommit(snapshot, record, nextRecord);
    publishEditing(null);
    return true;
  };

  /**
   * 批量提交多格编辑（供 Delete 清空与 Ctrl+V 电子表格矩阵粘贴使用）：
   * - 逐行运行 valueParser 与 validate；
   * - patch 模式 O(K) 写入 patchStore（0 次 coreRowModel 重建）；
   * - dataSource 模式合并为单次不可变数组替换（避免 K 次 O(N) 复制）。
   */
  const commitBatchEdits = async (entries: ReadonlyArray<BatchEditEntry>): Promise<number> => {
    if (entries.length === 0) return 0;
    const accepted: Array<{
      row: Row<TableFeatures, TData>;
      rowKey: STableRowKey;
      record: TData;
      values: Record<string, unknown>;
      nextRecord: TData;
      editing: STableEditingState;
    }> = [];

    for (let i = 0; i < entries.length; i++) {
      const item = entries[i]!;
      const row = getRow(item.rowKey);
      if (!row) continue;
      const rowIndex = getRowVisibleIndex(row);
      const record = resolveEffectiveRecord(row);
      if (editConfig.value?.getRowEditable?.(record, rowIndex) === false) continue;

      const parsedValues: Record<string, unknown> = {};
      for (const [columnId, rawValue] of Object.entries(item.values)) {
        const column = columnMap.value.get(columnId);
        if (!isColumnEditable(column, record, rowIndex)) continue;
        parsedValues[columnId] = column?.valueParser
          ? column.valueParser(rawValue, record, rowIndex)
          : rawValue;
      }
      const columnIds = Object.keys(parsedValues);
      if (columnIds.length === 0) continue;

      const editingSnapshot: STableEditingState = {
        mode: columnIds.length === 1 ? 'cell' : 'row',
        rowKey: item.rowKey,
        columnId: columnIds.length === 1 ? columnIds[0] : undefined,
        values: parsedValues,
      };

      if (editConfig.value?.validate) {
        try {
          const validation = await editConfig.value.validate(parsedValues, record, rowIndex);
          if (validation === false || typeof validation === 'string') {
            onValidateError(
              typeof validation === 'string' ? validation : undefined,
              editingSnapshot,
              record
            );
            continue;
          }
        } catch (cause) {
          onValidateError(
            cause instanceof Error ? cause.message : String(cause),
            editingSnapshot,
            record
          );
          continue;
        }
      }

      const nextRecord = applyEditingValues(record, parsedValues, (columnId) =>
        columnMap.value.get(columnId)
      );
      accepted.push({
        row,
        rowKey: item.rowKey,
        record,
        values: parsedValues,
        nextRecord,
        editing: editingSnapshot,
      });
    }

    if (accepted.length === 0) return 0;

    if (editConfig.value?.updateMode === 'patch') {
      for (const item of accepted) {
        const patch = patchStore
          ? patchStore.writePatch(
              item.row.id,
              item.rowKey,
              item.row.original,
              item.values,
              item.nextRecord
            )
          : {
              rowKey: item.rowKey,
              values: { ...item.values },
              previousRecord: item.record,
              nextRecord: item.nextRecord,
              revision: ++fallbackPatchRevision,
            };
        onPatch(patch);
        onCommit(item.editing, item.record, item.nextRecord);
      }
      return accepted.length;
    }

    // dataSource 模式：在单次数组副本内替换所有命中行，只派发一次 update:dataSource。
    let nextData = dataSource.value;
    let changed = false;
    if (!tree.value) {
      const replacementByOriginal = new Map<TData, TData>();
      for (const item of accepted) {
        replacementByOriginal.set(item.row.original, item.nextRecord);
      }
      const cloned = nextData.slice();
      for (let i = 0; i < cloned.length; i++) {
        const replacement = replacementByOriginal.get(cloned[i]!);
        if (replacement !== undefined) {
          cloned[i] = replacement;
          changed = true;
        }
      }
      if (changed) nextData = cloned;
    } else {
      for (const item of accepted) {
        const replaced = replaceRecordInTree(
          nextData,
          item.row.original,
          item.nextRecord,
          tree.value
        );
        if (replaced.found) {
          nextData = replaced.data;
          changed = true;
        }
      }
    }

    if (!changed) return 0;
    onUpdateDataSource(nextData);
    for (const item of accepted) {
      onCommit(item.editing, item.record, item.nextRecord);
    }
    return accepted.length;
  };

  const cancelEdit = () => {
    const current = editingState.value;
    if (!current) return;
    validationError.value = null;
    const row = getRow(current.rowKey);
    if (row) onCancel(cloneEditing(current)!, resolveEffectiveRecord(row));
    publishEditing(null);
  };

  const handleEditTrigger = (
    payload: STableCellEvent<TData, MouseEvent>,
    trigger: 'click' | 'dblclick'
  ) => {
    if (getEffectiveTrigger(payload.columnId) !== trigger) return;
    startEdit(payload.rowKey, payload.columnId);
  };

  return {
    editingState,
    editingTarget,
    validationError,
    getDraftValue,
    getValidationError,
    canEditCell,
    canKeyboardEditCell,
    startCellEdit,
    startCellEditWithValue,
    startRowEdit,
    setEditValue,
    commitEdit,
    commitBatchEdits,
    cancelEdit,
    handleEditTrigger,
  };
};
