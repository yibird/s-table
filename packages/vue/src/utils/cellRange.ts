import type { STableCellRangeSelection } from '../types';

/**
 * 归一化单元格框选配置。
 * 支持布尔值、'single' 以及完整配置对象，对齐 Surely Vue 的使用方式。
 */
export const normalizeCellRangeSelection = (
  config: boolean | 'single' | STableCellRangeSelection | undefined
): STableCellRangeSelection | undefined => {
  if (config === true) {
    return { multi: true };
  }
  if (config === 'single') {
    return { multi: false };
  }
  if (!config || typeof config !== 'object') {
    return undefined;
  }
  return { ...config };
};

/**
 * 解析 `rangeSelection` 别名与 `cellRangeSelection`。
 *
 * 未传别名时沿用 cellRangeSelection；显式 false 表示关闭。
 */
export const resolveCellRangeSelection = (
  rangeSelection: boolean | 'single' | STableCellRangeSelection | undefined,
  cellRangeSelection: boolean | 'single' | STableCellRangeSelection | undefined
): STableCellRangeSelection | undefined =>
  normalizeCellRangeSelection(rangeSelection ?? cellRangeSelection);
