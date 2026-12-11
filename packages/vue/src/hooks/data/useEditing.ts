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

  /**
   * 运行业务校验器并归一化结果。
   *
   * `false` 与字符串都视为失败；抛错同样视为失败并取 `cause.message`。
   * 失败原因为显式 `false` 时 `message` 为 `undefined`，调用方据此区分
   * 「记录校验错误气泡」与「仅派发事件」两种语义。
   */
  const runValidation = async (
    values: Record<string, unknown>,
    record: TData,
    rowIndex: number
  ): Promise<{ failed: boolean; message: string | undefined }> => {
    const validate = editConfig.value?.validate;
    if (!validate) return { failed: false, message: undefined };
    try {
      const validation = await validate(values, record, rowIndex);
      if (validation === false) return { failed: true, message: undefined };
      if (typeof validation === 'string') return { failed: true, message: validation };
      return { failed: false, message: undefined };
    } catch (cause) {
      return { failed: true, message: cause instanceof Error ? cause.message : String(cause) };
    }
  };

  /**
   * 异步校验返回后判断本次提交事务是否仍然有效。
   * 期间若有新的提交开始（`latestCommit` 前进）、草稿被替换或外部同步过受控值
   * （`editingRevision` 前进 / 状态不再等价），旧事务必须整体放弃：
   * 既不能覆盖新草稿，也不能关闭新编辑器，更不能为已失效的事务派发事件。
   */
  const isTransactionAlive = (
    commitId: number,
    revision: number,
    snapshot: STableEditingState
  ): boolean =>
    commitId === latestCommit &&
    revision === editingRevision &&
    sameEditingState(editingState.value, snapshot);

  /**
   * 构造并派发一次 patch。
   * 有 patchStore 时走 O(1) 写入；缺失时退回结构等价的本地对象（自增 revision），
   * 让无 patchStore 的调用方仍能收到完整 patch 事件。
   */
  const emitPatch = (input: {
    row: Row<TableFeatures, TData>;
    rowKey: STableRowKey;
    previousRecord: TData;
    values: Record<string, unknown>;
    nextRecord: TData;
  }) => {
    const patch = patchStore
      ? patchStore.writePatch(
          input.row.id,
          input.rowKey,
          input.row.original,
          input.values,
          input.nextRecord
        )
      : {
          rowKey: input.rowKey,
          values: { ...input.values },
          previousRecord: input.previousRecord,
          nextRecord: input.nextRecord,
          revision: ++fallbackPatchRevision,
        };
    onPatch(patch);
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

    // 校验器异常与显式校验失败都属于编辑生命周期的一部分，且只为仍然有效的事务派发事件。
    const { failed, message } = await runValidation(
      snapshot.values,
      record,
      getRowVisibleIndex(row)
    );
    if (!isTransactionAlive(commitId, revision, snapshot)) return false;

    if (failed) {
      if (message !== undefined) {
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
      emitPatch({
        row,
        rowKey: snapshot.rowKey,
        previousRecord: record,
        values: snapshot.values,
        nextRecord,
      });
    } else {
      const replaced = replaceRecordInTree(dataSource.value, row.original, nextRecord, tree.value);
      if (!replaced.found) return false;
      onUpdateDataSource(replaced.data);
    }
    onCommit(snapshot, record, nextRecord);
    publishEditing(null);
    return true;
  };

  /** 已通过解析与校验、等待落盘的单个批量条目。 */
  type AcceptedBatchEdit = {
    row: Row<TableFeatures, TData>;
    rowKey: STableRowKey;
    record: TData;
    values: Record<string, unknown>;
    nextRecord: TData;
    editing: STableEditingState;
  };

  /**
   * 解析并校验单个批量条目；返回 `null` 表示该条被跳过
   * （行不存在 / 行不可编辑 / 无任何可编辑列 / 校验失败）。
   */
  const prepareBatchEntry = async (item: BatchEditEntry): Promise<AcceptedBatchEdit | null> => {
    const row = getRow(item.rowKey);
    if (!row) return null;
    const rowIndex = getRowVisibleIndex(row);
    const record = resolveEffectiveRecord(row);
    if (editConfig.value?.getRowEditable?.(record, rowIndex) === false) return null;

    // `item.values` 可能来自外部粘贴数据，缺失时按空对象处理而不是抛错。
    const parsedValues: Record<string, unknown> = {};
    for (const [columnId, rawValue] of Object.entries(item.values ?? {})) {
      const column = columnMap.value.get(columnId);
      if (!isColumnEditable(column, record, rowIndex)) continue;
      parsedValues[columnId] = column?.valueParser
        ? column.valueParser(rawValue, record, rowIndex)
        : rawValue;
    }
    const columnIds = Object.keys(parsedValues);
    if (columnIds.length === 0) return null;

    const editingSnapshot: STableEditingState = {
      mode: columnIds.length === 1 ? 'cell' : 'row',
      rowKey: item.rowKey,
      columnId: columnIds.length === 1 ? columnIds[0] : undefined,
      values: parsedValues,
    };

    const { failed, message } = await runValidation(parsedValues, record, rowIndex);
    if (failed) {
      onValidateError(message, editingSnapshot, record);
      return null;
    }

    return {
      row,
      rowKey: item.rowKey,
      record,
      values: parsedValues,
      nextRecord: applyEditingValues(record, parsedValues, (columnId) =>
        columnMap.value.get(columnId)
      ),
      editing: editingSnapshot,
    };
  };

  /**
   * dataSource 模式：把所有已接受的编辑合并进单次数组副本，
   * 只派发一次 `update:dataSource`（避免 K 次 O(N) 复制）。
   * 返回 `null` 表示没有任何行被实际替换。
   */
  const applyBatchToDataSource = (accepted: readonly AcceptedBatchEdit[]): TData[] | null => {
    const currentData = dataSource.value;
    if (!Array.isArray(currentData)) return null;

    let nextData = currentData;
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
    return changed ? nextData : null;
  };

  /**
   * 批量提交多格编辑（供 Delete 清空与 Ctrl+V 电子表格矩阵粘贴使用）：
   * - 逐行运行 valueParser 与 validate；
   * - patch 模式 O(K) 写入 patchStore（0 次 coreRowModel 重建）；
   * - dataSource 模式合并为单次不可变数组替换（避免 K 次 O(N) 复制）。
   */
  const commitBatchEdits = async (entries: ReadonlyArray<BatchEditEntry>): Promise<number> => {
    if (!Array.isArray(entries) || entries.length === 0) return 0;

    // 阶段一：逐条解析 + 校验（保持声明顺序，校验事件按行顺序派发）。
    const accepted: AcceptedBatchEdit[] = [];
    for (let i = 0; i < entries.length; i++) {
      const prepared = await prepareBatchEntry(entries[i]!);
      if (prepared) accepted.push(prepared);
    }
    if (accepted.length === 0) return 0;

    // 阶段二：统一落盘（patch 模式逐条写入；dataSource 模式单次替换）。
    if (editConfig.value?.updateMode === 'patch') {
      for (const item of accepted) {
        emitPatch({
          row: item.row,
          rowKey: item.rowKey,
          previousRecord: item.record,
          values: item.values,
          nextRecord: item.nextRecord,
        });
        onCommit(item.editing, item.record, item.nextRecord);
      }
      return accepted.length;
    }

    const nextData = applyBatchToDataSource(accepted);
    if (!nextData) return 0;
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
