import type { STableRowKey, STableSelectionIntent } from '../types/row';
import { sameValues } from '../utils/same';
import { encodeRowKey } from '../utils/resolveRowKey';

export type STableSelectionType = 'checkbox' | 'radio';

export const EMPTY_SELECTION_INTENT: STableSelectionIntent = {
  mode: 'include',
  includedRowKeys: [],
};

export const cloneSelectionIntent = (intent: STableSelectionIntent): STableSelectionIntent =>
  intent.mode === 'all'
    ? { mode: 'all', excludedRowKeys: [...intent.excludedRowKeys] }
    : { mode: 'include', includedRowKeys: [...intent.includedRowKeys] };

export const sameSelectionIntent = (
  left: STableSelectionIntent | undefined,
  right: STableSelectionIntent
): boolean => {
  if (!left || left.mode !== right.mode) return false;
  const leftKeys = left.mode === 'all' ? left.excludedRowKeys : left.includedRowKeys;
  const rightKeys = right.mode === 'all' ? right.excludedRowKeys : right.includedRowKeys;
  return sameValues(leftKeys, rightKeys);
};

export const normalizeSelectionIntent = (
  intent: STableSelectionIntent,
  selectionType: STableSelectionType = 'checkbox'
): STableSelectionIntent => {
  if (selectionType === 'radio') {
    return intent.mode === 'include'
      ? { mode: 'include', includedRowKeys: intent.includedRowKeys.slice(0, 1) }
      : cloneSelectionIntent(EMPTY_SELECTION_INTENT);
  }
  const keys = intent.mode === 'all' ? intent.excludedRowKeys : intent.includedRowKeys;
  const seen = new Set<string>();
  const unique = keys.filter((key) => {
    const identity = encodeRowKey(key);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
  return intent.mode === 'all'
    ? { mode: 'all', excludedRowKeys: unique }
    : { mode: 'include', includedRowKeys: unique };
};

export const updateSelectionIntentRows = (
  current: STableSelectionIntent,
  keys: Iterable<STableRowKey>,
  selected: boolean | ((key: STableRowKey) => boolean),
  selectionType: STableSelectionType = 'checkbox'
): STableSelectionIntent => {
  const shouldSelect = (key: STableRowKey) =>
    typeof selected === 'boolean' ? selected : selected(key);
  if (selectionType === 'radio') {
    const first = keys[Symbol.iterator]().next();
    return !first.done && shouldSelect(first.value)
      ? { mode: 'include', includedRowKeys: [first.value] }
      : cloneSelectionIntent(EMPTY_SELECTION_INTENT);
  }
  // Set 保持原来的键序，并区分同文本的 string / number；整批操作只复制一次。
  const currentKeys = new Set(
    current.mode === 'all' ? current.excludedRowKeys : current.includedRowKeys
  );
  for (const key of keys) {
    if (shouldSelect(key) !== (current.mode === 'all')) currentKeys.add(key);
    else currentKeys.delete(key);
  }
  const nextKeys = [...currentKeys];
  return current.mode === 'all'
    ? { mode: 'all', excludedRowKeys: nextKeys }
    : { mode: 'include', includedRowKeys: nextKeys };
};
