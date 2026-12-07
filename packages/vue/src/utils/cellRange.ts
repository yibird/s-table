import type { STableCellRangeSelection } from '../types';

/**
 * 归一化单元格框选配置。
 * 支持布尔值（`true` 多区间）、`'single'`（单区间）以及完整配置对象。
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
