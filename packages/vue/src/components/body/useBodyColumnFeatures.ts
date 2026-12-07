import { computed, type CSSProperties } from 'vue';
import type { RowData } from '@tanstack/vue-table';
import type { STableColumn } from '../../types';
import { isInternalColumn, resolveColumnAlignStyle } from '../../utils/column';

export type BodyColumnFeatures = {
  alignStyleById: Map<string, CSSProperties>;
  /** 未定义自定义 cell / aggregatedCell 的业务列集合，可直接输出纯文本，跳过 CachedCellContent 组件实例化。 */
  plainTextColumnIds: ReadonlySet<string>;
  /** 存在任一内置 spanRows / spanColumns 列定义时激活单元格合并属性求值。 */
  hasSpanning: boolean;
};

const sameBodyColumnFeatures = (left: BodyColumnFeatures, right: BodyColumnFeatures) => {
  if (
    left.hasSpanning !== right.hasSpanning ||
    left.alignStyleById.size !== right.alignStyleById.size ||
    left.plainTextColumnIds.size !== right.plainTextColumnIds.size
  ) {
    return false;
  }
  for (const [id, style] of right.alignStyleById) {
    if (left.alignStyleById.get(id)?.textAlign !== style.textAlign) return false;
  }
  for (const id of right.plainTextColumnIds) {
    if (!left.plainTextColumnIds.has(id)) return false;
  }
  return true;
};

type UseBodyColumnFeaturesOptions<TData extends RowData> = {
  getVisibleColumnIds: () => readonly string[];
  getColumnById: (columnId: string) => STableColumn<TData> | undefined;
};

/**
 * 列能力预编译模块：
 * 把对齐样式、「纯文本直出列」与合并标记一次性映射为 O(1) 查找表，
 * 并用引用比较保留旧对象，避免列宽等无关状态变化连带失效行渲染缓存。
 */
export const useBodyColumnFeatures = <TData extends RowData>({
  getVisibleColumnIds,
  getColumnById,
}: UseBodyColumnFeaturesOptions<TData>) => {
  const bodyColumnFeatures = computed<BodyColumnFeatures>((previous) => {
    const alignStyleById = new Map<string, CSSProperties>();
    const plainTextColumnIds = new Set<string>();
    let hasSpanning = false;
    for (const id of getVisibleColumnIds()) {
      const column = getColumnById(id);
      const alignStyle = resolveColumnAlignStyle(column);
      if (alignStyle) alignStyleById.set(id, alignStyle);
      if (
        column &&
        !isInternalColumn(id) &&
        column.cell === undefined &&
        column.aggregatedCell === undefined
      ) {
        plainTextColumnIds.add(id);
      }
      if (column?.spanRows !== undefined || column?.spanColumns !== undefined) {
        hasSpanning = true;
      }
    }
    const next: BodyColumnFeatures = { alignStyleById, plainTextColumnIds, hasSpanning };
    return previous && sameBodyColumnFeatures(previous, next) ? previous : next;
  });

  const getAlignStyle = (columnId: string) => bodyColumnFeatures.value.alignStyleById.get(columnId);
  const isPlainTextCell = (columnId: string): boolean =>
    bodyColumnFeatures.value.plainTextColumnIds.has(columnId);
  const hasSpanning = computed(() => bodyColumnFeatures.value.hasSpanning);

  return { bodyColumnFeatures, getAlignStyle, isPlainTextCell, hasSpanning };
};
