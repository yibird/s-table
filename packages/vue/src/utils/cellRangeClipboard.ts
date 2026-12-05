import { serializeDelimitedRows } from '@zchengfeng/s-table-core';
import type {
  STableCellRange,
  STableCellRangeCopyEvent,
  STableCopyOptions,
  STableRangeCellTextContext,
} from '../types';
import { isInternalColumn } from './column';

/** 用同一列投影序列化每个区间，避免 API 多区间与原生复制的列、表头和转义不一致。 */
export const serializeRangeBlock = (
  range: STableCellRange,
  displayIds: readonly string[],
  grid: readonly (readonly unknown[])[],
  options: STableCopyOptions,
  source: STableCellRangeCopyEvent['source'],
  getHeader: (id: string) => unknown,
  format?: (context: STableRangeCellTextContext) => string
) => {
  const indices: number[] = [];
  const columnIds = displayIds.filter((id, i) => {
    if (isInternalColumn(id)) return false;
    indices.push(i);
    return true;
  });
  const values =
    indices.length === displayIds.length ? grid : grid.map((row) => indices.map((i) => row[i]));
  const headers =
    options.includeHeaders || format
      ? columnIds.map((id) => {
          const header = getHeader(id);
          return typeof header === 'string' || typeof header === 'number' ? String(header) : id;
        })
      : [];
  const text =
    format?.({ range: { ...range }, values, headers, columnIds, source }) ??
    serializeDelimitedRows(options.includeHeaders ? [headers, ...values] : values, {
      delimiter: options.delimiter ?? '\t',
      preventFormulaInjection: options.preventFormulaInjection,
    });
  return { text, columnIds };
};
