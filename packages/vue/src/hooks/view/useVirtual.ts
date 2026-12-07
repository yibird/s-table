import { computed, shallowRef, watch, type Ref } from 'vue';
import {
  elementScroll,
  observeElementOffset,
  useVirtualizer,
  type Range,
  type VirtualItem,
  type Virtualizer,
} from '@tanstack/vue-virtual';
import type { Row, RowData, TableFeatures } from '@tanstack/vue-table';
import {
  computeDirectionalVirtualRange,
  resolveEstimateSize,
  resolveFixedRowHeight,
  resolveOverscan,
  resolveSpacerHeights,
  resolveVirtualScrollScale,
} from '@zchengfeng/s-table-core';
import type { STableRowKey, STableVirtualProps } from '../../types';
import { isRowVirtualEnabled } from '../../utils';
import { useExpandedRow } from '../data/useExpandedRow';

/**
 * `useVirtual` 的入参约束。
 */
type UseSTableVirtualOptions<TData extends RowData> = {
  /** 虚拟配置（来自 props.virtual）。 */
  virtual: Readonly<Ref<boolean | STableVirtualProps<TData> | undefined>>;
  /** TanStack Table 全量行（来自 useSTable 返回的 rows）。 */
  rows: Readonly<Ref<Row<TableFeatures, TData>[]>>;
  /** 滚动容器 DOM 引用（绑定到 `.s-table-container`）。 */
  scrollElementRef: Readonly<Ref<HTMLElement | null>>;
  /** 展开行键值（用于把展开内容并入同一逻辑行块测量）。 */
  expandedRowKeys?: Readonly<Ref<STableRowKey[]>>;
  /** 按 row.id 保留已测量高度。 */
  preserveRow?: Readonly<Ref<boolean | undefined>>;
  /** 任一可见列启用 autoHeight 时强制动态测量。 */
  hasAutoHeight?: Readonly<Ref<boolean>>;
};

/**
 * 从 virtual 配置中解析 STableVirtualProps 对象。
 */
function resolveVirtualConfig<TData extends RowData>(
  virtual: boolean | STableVirtualProps<TData> | undefined
): Pick<STableVirtualProps<TData>, 'estimateSize' | 'rowHeight' | 'overscan'> | null {
  if (virtual === true) return {};
  if (isRowVirtualEnabled(virtual) && typeof virtual === 'object') return virtual;
  return null;
}

/** 计算一个虚拟逻辑行块（主行 + 可选详情兄弟行）的高度。 */
export const measureVirtualRowBlock = (
  element: Element,
  entry: ResizeObserverEntry | undefined,
  fixedRowHeight: number | null
): number => {
  const mainEl = element as HTMLElement;
  const next = mainEl.nextElementSibling as HTMLElement | null;
  const isExpanded = next?.classList.contains('s-table-expanded-row') === true;

  // 固定行高模式不读取主行布局；只有详情兄弟行需要一次真实高度测量。
  if (fixedRowHeight != null) {
    return fixedRowHeight + (isExpanded ? next.offsetHeight : 0);
  }

  const box = entry?.borderBoxSize?.[0];
  const mainHeight = box ? Math.round(box.blockSize) : mainEl.offsetHeight;
  const expandedHeight = isExpanded ? next.offsetHeight : 0;
  return mainHeight + expandedHeight;
};

/**
 * 表格虚拟滚动 hook。
 *
 * 基于 `@tanstack/vue-virtual` 实现，只渲染可视区域内的行，
 * 通过 `<tr>` 占位撑开滚动高度，并支持动态行高测量。
 *
 */
export const useVirtual = <TData extends RowData>({
  virtual,
  rows,
  scrollElementRef,
  expandedRowKeys,
  preserveRow,
  hasAutoHeight,
}: UseSTableVirtualOptions<TData>) => {
  // ==================== 配置解析 ====================

  const virtualConfig = computed(() => resolveVirtualConfig(virtual.value));
  const virtualEnabled = computed(() => virtualConfig.value !== null);

  // overscan 上限 clamp 为 100，防止过大值导致渲染项爆炸。
  const overscan = computed(() => {
    const configured = virtualConfig.value?.overscan;
    return resolveOverscan(typeof configured === 'number' ? configured : configured?.y);
  });

  // 固定行高（用户显式配置）。设置后进入「固定行高」快路径。
  const fixedRowHeight = computed(() => {
    if (hasAutoHeight?.value) return null;
    const configured = virtualConfig.value?.rowHeight;
    return typeof configured === 'number' ? resolveFixedRowHeight(configured) : null;
  });

  // estimateSize：固定行高模式返回精确值（未测量的行即为该高度）；否则用预估值。
  const estimateSize = computed(() =>
    resolveEstimateSize(virtualConfig.value?.estimateSize, fixedRowHeight.value)
  );

  /**
   * 测量单个虚拟项（= 一个「逻辑行块」）的高度。
   *
   * 主行 `<tr data-index>` 被 ResizeObserver 观测；展开行是紧随其后的兄弟 `<tr>`，
   * 不带 data-index、不单独测量。这里把「主行 + 其展开兄弟行」的高度相加，
   * 使 virtualizer 的每个 item 覆盖整个逻辑行块，避免展开内容不计入总高度 /
   * 导致滚动定位失准。
   *
   * 说明：ResizeObserver 提供 borderBoxSize 时优先用它（仅覆盖主行），再补加展开行；
   * 否则回退 offsetHeight。
   */
  // ==================== Virtualizer ====================

  // 函数型 option 必须保持引用稳定。TanStack 把 getItemKey 引用纳入测量 memo；若用
  // getter 每次返回新闭包，仅修改 overscan 也会误触发一次 O(rows) 布局重算。
  const getScrollElement = () => (virtualEnabled.value ? scrollElementRef.value : null);
  /** preserveRow 模式下按 row.id 缓存实测高度，数据刷新后仍可作为估算值。 */
  const PRESERVED_HEIGHT_LIMIT = 5000;
  const preservedHeights = new Map<string, number>();
  watch(preserveRow ?? (() => undefined), (enabled) => {
    if (!enabled) preservedHeights.clear();
  });
  /** 函数式 rowHeight 结果缓存：虚拟器会反复估算未测量行，避免重复执行用户回调。 */
  const rowHeightCache = new Map<string, number | undefined>();
  const estimateItemSize = (index: number) => {
    const row = rows.value[index];
    if (preserveRow?.value) {
      const cached = row ? preservedHeights.get(row.id) : undefined;
      if (cached !== undefined) return cached;
    }
    const configured = virtualConfig.value?.rowHeight;
    if (typeof configured === 'function' && row) {
      if (rowHeightCache.has(row.id)) {
        const cached = rowHeightCache.get(row.id);
        return cached ?? estimateSize.value;
      }
      const height = configured(row.original, index);
      const valid =
        typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : undefined;
      rowHeightCache.set(row.id, valid);
      return valid ?? estimateSize.value;
    }
    return estimateSize.value;
  };
  /** 已展开主行的实测高度（仅记录展开行，供虚拟模式定位紧邻的展开详情行）。 */
  const measuredMainHeights = shallowRef(new Map<string, number>());
  /** 仅在触发超长高度缩放（>10M px）时同步 DOM 滚动位置，普通规模零开销。 */
  const scaledDomScrollTop = shallowRef(0);
  let virtualizerReady = false;

  const getCurrentScale = (instance?: Virtualizer<HTMLElement, Element>) => {
    const currentTotal = instance ? instance.getTotalSize() : 0;
    const viewportHeight =
      instance?.scrollRect?.height ?? scrollElementRef.value?.clientHeight ?? 0;
    return resolveVirtualScrollScale(currentTotal, viewportHeight);
  };

  /** 包装 TanStack 滚动监听：超长列表自动将 DOM scrollTop 线性映射到逻辑偏移。 */
  const observeScaledElementOffset = (
    instance: Virtualizer<HTMLElement, Element>,
    cb: (offset: number, isScrolling: boolean) => void
  ) =>
    observeElementOffset(instance, (domOffset, isScrolling) => {
      const scale = getCurrentScale(instance);
      if (scale.isScaled) {
        scaledDomScrollTop.value = domOffset;
        cb(scale.toVirtualOffset(domOffset), isScrolling);
        return;
      }
      cb(domOffset, isScrolling);
    });

  /** 包装 TanStack 编程滚动：逻辑目标偏移自动映射回 DOM scrollTop。 */
  const scaledElementScroll = (
    offset: number,
    options: { adjustments?: number; behavior?: ScrollBehavior },
    instance: Virtualizer<HTMLElement, Element>
  ) => {
    const scale = getCurrentScale(instance);
    if (!scale.isScaled) {
      elementScroll(offset, options, instance);
      return;
    }
    const domTarget = scale.toDomOffset(offset + (options.adjustments ?? 0));
    scaledDomScrollTop.value = domTarget;
    elementScroll(domTarget, { adjustments: 0, behavior: options.behavior }, instance);
  };

  /** 方向自适应虚拟范围提取器：快速滚动时向滚动方向倾斜缓冲，减少白屏。 */
  const directionalRangeExtractor = (range: Range): number[] => {
    const instance = virtualizerReady ? virtualizer.value : undefined;
    return computeDirectionalVirtualRange(
      range,
      instance?.scrollDirection ?? null,
      instance?.isScrolling ?? false
    );
  };

  // 逻辑行块高度：主行 + 展开兄弟行。与返回给 Body 的 measureElement（DOM 注册入口）不同。
  const measureElementBlock = (element: Element, entry: ResizeObserverEntry | undefined) => {
    const mainEl = element as HTMLElement;
    const next = mainEl.nextElementSibling as HTMLElement | null;
    const isExpanded = next?.classList.contains('s-table-expanded-row') === true;
    const height = measureVirtualRowBlock(element, entry, fixedRowHeight.value);
    if (isExpanded) {
      const rowId = mainEl.getAttribute('data-row-id');
      if (rowId) {
        const box = entry?.borderBoxSize?.[0];
        const mainHeight =
          fixedRowHeight.value ?? (box ? Math.round(box.blockSize) : mainEl.offsetHeight);
        if (mainHeight > 0 && measuredMainHeights.value.get(rowId) !== mainHeight) {
          const nextMap = new Map(measuredMainHeights.value);
          nextMap.set(rowId, mainHeight);
          measuredMainHeights.value = nextMap;
        }
      }
    }
    if (preserveRow?.value) {
      const index = Number(element.getAttribute('data-index'));
      const row = Number.isFinite(index) ? rows.value[index] : undefined;
      if (row) {
        if (!preservedHeights.has(row.id) && preservedHeights.size >= PRESERVED_HEIGHT_LIMIT) {
          // Map 按插入序迭代：淘汰最早写入的 key，避免长生命周期表格无限增长。
          const oldest = preservedHeights.keys().next().value;
          if (oldest !== undefined) preservedHeights.delete(oldest);
        }
        preservedHeights.set(row.id, height);
      }
    }
    return height;
  };
  const getItemKey = (index: number) => {
    const row = rows.value[index];
    if (!row) return index;
    return row.id;
  };

  const virtualizerOptions = computed(() => ({
    // 使用 TanStack 内置 enabled 生命周期：关闭时释放监听并清空测量缓存，
    // 避免再次开启后复用关闭前的旧行高。
    enabled: virtualEnabled.value,
    count: virtualEnabled.value ? rows.value.length : 0,
    getScrollElement,
    estimateSize: estimateItemSize,
    overscan: overscan.value,
    rangeExtractor: directionalRangeExtractor,
    observeElementOffset: observeScaledElementOffset,
    scrollToFn: scaledElementScroll,
    // TanStack Virtual 官方已提供观察器合帧；开启后测量与虚拟器布局更新都在下一帧执行，
    // 避免 ResizeObserver 回调内同步 resizeItem 触发浏览器的 loop 警告。
    useAnimationFrameWithResizeObserver: true,
    // 直接复用 TanStack 已解析的 row.id，避免虚拟热路径再次执行用户 rowKey 函数，
    // 并确保选择、展开、定位与虚拟测量使用完全相同的行身份。
    getItemKey,
    // 逻辑行块测量：主行 + 展开兄弟行。普通固定行不会进入此回调。
    measureElement: measureElementBlock,
  }));

  const virtualizer = useVirtualizer(virtualizerOptions);
  virtualizerReady = true;

  // ==================== 派生计算属性 ====================

  const virtualItems = computed<VirtualItem[]>(() => {
    if (!virtualEnabled.value) return [];
    return virtualizer.value.getVirtualItems();
  });

  const totalSize = computed<number>(() => {
    if (!virtualEnabled.value) return 0;
    return virtualizer.value.getTotalSize();
  });

  const scrollScale = computed(() =>
    resolveVirtualScrollScale(
      totalSize.value,
      virtualizer.value.scrollRect?.height ?? scrollElementRef.value?.clientHeight ?? 0
    )
  );

  const domTotalHeight = computed<number>(() => scrollScale.value.domTotalHeight);

  const getRowVisualTop = (itemStart: number): number => {
    const scale = scrollScale.value;
    if (!scale.isScaled) return itemStart;
    return scale.toRowVisualTop(
      itemStart,
      scaledDomScrollTop.value,
      virtualizer.value.scrollOffset ?? 0
    );
  };

  const getMeasuredMainHeight = (rowId: string, fallback: number): number =>
    measuredMainHeights.value.get(rowId) ?? fixedRowHeight.value ?? fallback;

  const spacerHeights = computed(() => resolveSpacerHeights(virtualItems.value, totalSize.value));
  const topSpacerHeight = computed(() => spacerHeights.value.top);
  const bottomSpacerHeight = computed(() => spacerHeights.value.bottom);

  // ==================== 行块测量（主行 + 展开兄弟行） ====================

  const { measureElement, measureExpandedElement, scheduleRenderedRowsMeasurement } =
    useExpandedRow({
      virtualizer,
      virtualEnabled,
      fixedRowHeight,
      scrollElementRef,
      expandedRowKeys,
    });

  // 只监听影响高度的策略和行代际；overscan / buffer 变化不重置布局。
  watch(
    [
      () => virtualConfig.value?.rowHeight,
      estimateSize,
      fixedRowHeight,
      () => hasAutoHeight?.value,
      virtualEnabled,
      rows,
    ],
    (next, previous) => {
      if (next.every((value, index) => value === previous[index])) return;
      rowHeightCache.clear();
      // preserveRow 可跨数据刷新复用实测值，但不能覆盖新的高度策略。
      if (next.slice(0, 5).some((value, index) => value !== previous[index])) {
        preservedHeights.clear();
      }
      if (!virtualEnabled.value) return;
      // TanStack 不追踪稳定 estimateSize / getItemKey 闭包内的配置或行引用变化。
      virtualizer.value.measure();
      scheduleRenderedRowsMeasurement();
    }
  );

  // ==================== 方法 ====================

  /** 普通表格按 DOM 行定位；公开滚动 API 不应因未启用虚拟化而静默失效。 */
  const scrollNativeRowToTop = (index: number) => {
    const scrollElement = scrollElementRef.value;
    if (!scrollElement) return;
    const row = scrollElement.querySelector<HTMLElement>(`.s-table-row[data-index="${index}"]`);
    if (!row) return;
    const offset =
      row.getBoundingClientRect().top -
      scrollElement.getBoundingClientRect().top +
      scrollElement.scrollTop;
    scrollElement.scrollTop = Math.max(0, offset);
  };

  /** 将指定索引的行滚动到可视区域顶部。 */
  const scrollToIndex = (index: number) => {
    if (virtualEnabled.value) {
      const scale = scrollScale.value;
      if (scale.isScaled) {
        const scrollElement = scrollElementRef.value;
        const clampedIndex = Math.max(0, Math.min(index, rows.value.length - 1));
        const item = virtualizer.value.measurementsCache[clampedIndex];
        if (scrollElement && item) {
          const domTarget = scale.toDomOffset(item.start);
          scaledDomScrollTop.value = domTarget;
          scrollElement.scrollTo?.({ top: domTarget, behavior: 'auto' });
          if (scrollElement.scrollTop !== domTarget) scrollElement.scrollTop = domTarget;
          return;
        }
      }
      virtualizer.value.scrollToIndex(index, { align: 'start' });
      return;
    }
    scrollNativeRowToTop(index);
  };

  /** 滚动到列表顶部。 */
  const scrollToTop = () => {
    if (virtualEnabled.value) {
      scaledDomScrollTop.value = 0;
      virtualizer.value.scrollToOffset(0);
      return;
    }
    const scrollElement = scrollElementRef.value;
    if (scrollElement) scrollElement.scrollTop = 0;
  };

  /** 滚动到列表末尾。 */
  const scrollToEnd = () => {
    if (virtualEnabled.value) {
      const scale = scrollScale.value;
      if (scale.isScaled) {
        const scrollElement = scrollElementRef.value;
        if (scrollElement) {
          const domTarget = scale.maxDomScroll;
          scaledDomScrollTop.value = domTarget;
          scrollElement.scrollTo?.({ top: domTarget, behavior: 'auto' });
          if (scrollElement.scrollTop !== domTarget) scrollElement.scrollTop = domTarget;
          return;
        }
      }
      virtualizer.value.scrollToEnd();
      return;
    }
    const scrollElement = scrollElementRef.value;
    if (scrollElement) {
      scrollElement.scrollTop = Math.max(
        0,
        scrollElement.scrollHeight - scrollElement.clientHeight
      );
    }
  };

  return {
    virtualEnabled,
    virtualItems,
    totalSize,
    domTotalHeight,
    fixedRowHeight,
    getRowVisualTop,
    getMeasuredMainHeight,
    topSpacerHeight,
    bottomSpacerHeight,
    measureElement,
    measureExpandedElement,
    scrollToIndex,
    scrollToTop,
    scrollToEnd,
  };
};
