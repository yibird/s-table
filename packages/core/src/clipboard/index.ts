import { protectFormulaPrefix } from '../utils/sanitize';

const QUOTE = '"';

export interface DelimitedCellOptions {
  /** 字段分隔符（CSV 为 `,`，剪贴板 TSV 为 `\t`）。 */
  delimiter: string;
  /** 是否阻止电子表格把字段当作公式执行。默认开启。 */
  preventFormulaInjection?: boolean;
}

/** RFC 4180 转义：包含分隔符、引号或换行时整体加引号并转义内部引号。 */
export const escapeDelimitedValue = (value: string, delimiter: string): string => {
  if (value === '') return value;
  if (
    !value.includes(delimiter) &&
    !value.includes(QUOTE) &&
    !value.includes('\n') &&
    !value.includes('\r')
  ) {
    return value;
  }
  return `${QUOTE}${value.replaceAll(QUOTE, QUOTE + QUOTE)}${QUOTE}`;
};

/** 把任意单元格值序列化为一个分隔符字段（含公式注入防护与 RFC 4180 转义）。 */
export const serializeDelimitedCell = (
  value: unknown,
  { delimiter, preventFormulaInjection = true }: DelimitedCellOptions
): string =>
  escapeDelimitedValue(
    protectFormulaPrefix(value == null ? '' : String(value), preventFormulaInjection),
    delimiter
  );

/** 把二维值矩阵序列化为分页文本（行以 CRLF 分隔，不含 BOM）。 */
export const serializeDelimitedRows = (
  rows: readonly (readonly unknown[])[],
  options: DelimitedCellOptions
): string =>
  rows
    .map((row) =>
      row.map((value) => serializeDelimitedCell(value, options)).join(options.delimiter)
    )
    .join('\r\n');

/**
 * 解析剪贴板 TSV / CSV 文本为二维字符串矩阵（RFC 4180 兼容）。
 * 支持 CRLF / LF、双引号包裹的跨行单元格以及 `""` 转义引号，并自动剔除 Excel 末尾附带的空行。
 */
export const parseDelimitedGrid = (text: string, delimiter = '\t'): string[][] => {
  if (!text) return [];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const length = text.length;

  for (let i = 0; i < length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === QUOTE) {
        if (i + 1 < length && text[i + 1] === QUOTE) {
          field += QUOTE;
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === QUOTE && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (i + 1 < length && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  // Excel / Sheets 复制末尾常带一个换行；仅当尾行确实包含数据时才追加。
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
};
