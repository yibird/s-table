import type { STableRowData, STableRowKey, STableRowKeyField } from '../types/row';

/** 检查值是否为有效的行标识（排除 NaN、Infinity、-0 等边界值）。 */
const isValidRowKeyValue = (value: unknown): value is string | number => {
  if (typeof value === 'string') return true;
  if (typeof value === 'number') {
    // NaN / Infinity / -Infinity 会导致编码碰撞
    if (!Number.isFinite(value)) return false;
    // -0 和 0 的 String() 结果相同，视为无效以避免 rowsById 冲突
    if (Object.is(value, -0)) return false;
    return true;
  }
  return false;
};

export interface ResolveRowKeyOptions {
  onInvalid?: (message: string) => void;
}

/**
 * 从行数据中提取唯一标识。
 *
 * @param record 行数据。
 * @param index 行索引（rowKey 未提供时的 fallback）。
 * @param rowKey 行标识配置，支持函数或属性名。
 * @returns 行唯一标识。
 */
export function resolveRowKey<TData extends STableRowData>(
  record: TData,
  index: number,
  rowKey?: STableRowKeyField<TData> | ((record: TData) => STableRowKey) | undefined,
  options: Readonly<ResolveRowKeyOptions> = {}
): STableRowKey {
  if (typeof rowKey === 'function') {
    const value = rowKey(record);
    if (isValidRowKeyValue(value)) return value;
    // NaN / Infinity / -0 等无效值回退到索引，避免 rowsById 冲突
    if (typeof value === 'number' || typeof value === 'string') {
      options.onInvalid?.(
        `[STable] rowKey 函数返回了无效值 ${String(value)}（第 ${index} 行），已回退到索引。`
      );
      return index;
    }
    throw new TypeError('[STable] `rowKey` 函数必须返回 string 或 number。');
  }
  if (typeof rowKey === 'string') {
    // 防御原型链属性（如 constructor、toString）：仅检查自有属性
    if (!Object.prototype.hasOwnProperty.call(record, rowKey)) {
      options.onInvalid?.(
        `[STable] 数据行缺少自有属性 "${rowKey}"（第 ${index} 行），已回退到索引。`
      );
      return index;
    }
    const value = record[rowKey as keyof TData];
    if (isValidRowKeyValue(value)) return value;
    if (typeof value === 'number' || typeof value === 'string') {
      options.onInvalid?.(
        `[STable] rowKey 字段 "${rowKey}" 的值 ${String(value)} 无效（第 ${index} 行），已回退到索引。`
      );
      return index;
    }
    throw new TypeError(`[STable] 数据行缺少有效的 rowKey 字段 "${rowKey}"。`);
  }
  return index;
}

/** 普通键不换 ID；含控制字符的字符串单独编码，避免在 SSR 属性或 CSS 选择器中丢失字符。 */
export const encodeRowKey = (key: STableRowKey): string => {
  if (typeof key === 'number') return `n:${key}`;
  if (/[\0\r\n\f]/.test(key)) return `q:${JSON.stringify(key)}`;
  return `s:${key}`;
};

/** 第 2 次出现起使用独立命名空间，不与任意合法业务键冲突。 */
export const disambiguateRowId = (baseId: string, occurrence: number): string =>
  occurrence <= 1 ? baseId : `d:${occurrence}:${baseId}`;

/** 从内部 row.id 还原业务键，无需重新执行用户 rowKey 函数。 */
export const decodeRowKey = (rowId: string): STableRowKey => {
  // 旧版本为重复键附加 NUL 后缀；只读兼容，新生成的 ID 不再含有 NUL。
  const legacySuffix = rowId.indexOf('\0');
  const encoded =
    legacySuffix >= 0
      ? rowId.slice(0, legacySuffix)
      : rowId.startsWith('d:')
        ? rowId.replace(/^d:\d+:/, '')
        : rowId;
  if (encoded.startsWith('q:"') && encoded.endsWith('"')) {
    try {
      return JSON.parse(encoded.slice(2)) as string;
    } catch {
      return rowId;
    }
  }
  if (encoded.startsWith('s:')) return encoded.slice(2);
  if (encoded.startsWith('n:')) {
    const numeric = Number(encoded.slice(2));
    if (Number.isFinite(numeric)) return numeric;
  }
  // 防御高级用户注入的非 STable row.id，不对未知编码做猜测性转换。
  return encoded;
};

/** 在一次 data 引用的行模型构建中分配唯一 row.id，并对重复业务 key 告警一次。 */
export const createRowIdAllocator = () => {
  let source: readonly unknown[] | undefined;
  const counts = new Map<string, number>();
  let warnedDuplicate = false;

  /** Row Model 每次重建都重新按遍历顺序分配重复 key 的后缀。 */
  const resetForBuild = (next: readonly unknown[]) => {
    source = next;
    counts.clear();
  };

  return {
    resetIfSourceChanged(next: readonly unknown[]) {
      if (next !== source) resetForBuild(next);
    },
    resetForBuild,
    alloc(baseId: string, publicKey?: STableRowKey): string {
      const occurrence = (counts.get(baseId) ?? 0) + 1;
      counts.set(baseId, occurrence);
      const id = disambiguateRowId(baseId, occurrence);
      if (occurrence === 2 && !warnedDuplicate) {
        warnedDuplicate = true;
        console.warn(
          `[STable] 检测到重复的 rowKey "${publicKey ?? baseId}"。行标识必须在整棵树中唯一，否则选择、展开和虚拟滚动状态会互相覆盖。`
        );
      }
      return id;
    },
  };
};
