export const DEFAULT_OVERSCAN = 15;
export const MAX_OVERSCAN = 100;
export const MIN_ROW_HEIGHT = 20;
export const DEFAULT_ESTIMATE_SIZE = 47;
/**
 * 浏览器安全的最大滚动容器高度（px）。
 * Chromium 约 33.5M px、Firefox 约 17.8M px；统一收敛在 10M px 内避免超长列表被截断产生白屏。
 */
export const MAX_VIRTUAL_SCROLL_HEIGHT = 10_000_000;

export interface VirtualScrollScale {
  /** 是否触发了高度缩放（totalSize > maxScrollHeight）。 */
  isScaled: boolean;
  /** 写入 DOM 滚动轨道的实际高度（px）。 */
  domTotalHeight: number;
  /** 逻辑总高度（px）。 */
  virtualTotalHeight: number;
  /** DOM 可滚动最大距离（px）。 */
  maxDomScroll: number;
  /** 逻辑可滚动最大距离（px）。 */
  maxVirtualScroll: number;
  /** DOM scrollTop → 逻辑偏移（供虚拟器计算可见索引）。 */
  toVirtualOffset: (domOffset: number) => number;
  /** 逻辑偏移 → DOM scrollTop（供 scrollToIndex / scrollToOffset 写回滚动条）。 */
  toDomOffset: (virtualOffset: number) => number;
  /** 将逻辑行起点转换为 DOM 轨道内的 translateY 坐标（px）。 */
  toRowVisualTop: (itemStart: number, domScrollTop: number, virtualScrollTop: number) => number;
}

/** 计算虚拟列表的高度缩放映射；总高度未超限时返回 1:1 恒等映射。 */
export const resolveVirtualScrollScale = (
  totalSize: number,
  viewportSize: number,
  maxScrollHeight = MAX_VIRTUAL_SCROLL_HEIGHT
): VirtualScrollScale => {
  const safeTotal = Number.isFinite(totalSize) && totalSize > 0 ? totalSize : 0;
  const safeViewport = Number.isFinite(viewportSize) && viewportSize > 0 ? viewportSize : 0;
  const safeMax =
    Number.isFinite(maxScrollHeight) && maxScrollHeight > 0
      ? maxScrollHeight
      : MAX_VIRTUAL_SCROLL_HEIGHT;
  const isScaled = safeTotal > safeMax;
  const domTotalHeight = isScaled ? safeMax : safeTotal;
  const maxDomScroll = Math.max(1, domTotalHeight - safeViewport);
  const maxVirtualScroll = Math.max(1, safeTotal - safeViewport);

  if (!isScaled) {
    return {
      isScaled: false,
      domTotalHeight,
      virtualTotalHeight: safeTotal,
      maxDomScroll,
      maxVirtualScroll,
      toVirtualOffset: (domOffset) => domOffset,
      toDomOffset: (virtualOffset) => virtualOffset,
      toRowVisualTop: (itemStart) => itemStart,
    };
  }

  return {
    isScaled: true,
    domTotalHeight,
    virtualTotalHeight: safeTotal,
    maxDomScroll,
    maxVirtualScroll,
    toVirtualOffset: (domOffset) => {
      if (domOffset <= 0) return 0;
      if (domOffset >= maxDomScroll) return maxVirtualScroll;
      return (domOffset / maxDomScroll) * maxVirtualScroll;
    },
    toDomOffset: (virtualOffset) => {
      if (virtualOffset <= 0) return 0;
      if (virtualOffset >= maxVirtualScroll) return maxDomScroll;
      return (virtualOffset / maxVirtualScroll) * maxDomScroll;
    },
    toRowVisualTop: (itemStart, domScrollTop, virtualScrollTop) =>
      domScrollTop + (itemStart - virtualScrollTop),
  };
};

export interface DirectionalRangeInput {
  startIndex: number;
  endIndex: number;
  overscan: number;
  count: number;
}

/**
 * 方向自适应虚拟索引窗口：
 * - 静止时对称前后缓冲；
 * - 快速滚动时把主要缓冲倾斜到前进方向（滞后 25% / 前瞻 150%，受 MAX_OVERSCAN 约束），
 *   在不明显增加稳态 DOM 数量的前提下显著降低快速滚屏白屏概率。
 */
export const computeDirectionalVirtualRange = (
  range: DirectionalRangeInput,
  direction: 'forward' | 'backward' | null,
  isScrolling: boolean
): number[] => {
  const { startIndex, endIndex, overscan, count } = range;
  if (count <= 0) return [];
  const safeOverscan = Math.max(0, Math.min(MAX_OVERSCAN, Math.trunc(overscan)));
  let before = safeOverscan;
  let after = safeOverscan;

  if (isScrolling && direction && safeOverscan > 0) {
    const behind = Math.max(1, Math.ceil(safeOverscan * 0.25));
    const ahead = Math.min(MAX_OVERSCAN, Math.ceil(safeOverscan * 1.5));
    if (direction === 'forward') {
      before = behind;
      after = ahead;
    } else {
      before = ahead;
      after = behind;
    }
  }

  const start = Math.max(0, startIndex - before);
  const end = Math.min(count - 1, endIndex + after);
  const length = end - start + 1;
  if (length <= 0) return [];
  const result: number[] = [];
  for (let i = 0; i < length; i++) {
    result.push(start + i);
  }
  return result;
};

/** 解析 overscan：非负整数，默认 15，上限 100。 */
export const resolveOverscan = (value: number | undefined): number => {
  const resolved =
    typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? Math.trunc(value)
      : DEFAULT_OVERSCAN;
  return Math.min(resolved, MAX_OVERSCAN);
};

/** 解析固定行高：有限正数且不低于 20；未配置返回 null。 */
export const resolveFixedRowHeight = (value: number | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.max(value, MIN_ROW_HEIGHT)
    : null;

/** 估算行高：固定行高优先，否则取用户配置的有限正数，最后回退 47。 */
export const resolveEstimateSize = (
  value: number | undefined,
  fixedRowHeight: number | null
): number => {
  if (fixedRowHeight != null) return fixedRowHeight;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : DEFAULT_ESTIMATE_SIZE;
};

/** 由虚拟项计算上下 spacer 高度。 */
export const resolveSpacerHeights = (
  items: readonly { start: number; end: number }[],
  totalSize: number
): { top: number; bottom: number } => {
  if (items.length === 0) return { top: 0, bottom: 0 };
  return {
    top: items[0]!.start,
    bottom: totalSize - items[items.length - 1]!.end,
  };
};
