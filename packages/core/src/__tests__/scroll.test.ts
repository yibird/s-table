import { describe, expect, it } from 'vite-plus/test';
import {
  DEFAULT_SCROLL_TO_BOTTOM_OFFSET,
  MAX_VIRTUAL_SCROLL_HEIGHT,
  computeDirectionalVirtualRange,
  computeScrollSpeed,
  createVirtualRowPool,
  normalizeScrollToBottomOffset,
  parseDelimitedGrid,
  resolveVirtualScrollScale,
  serializeDelimitedRows,
} from '../index';

describe('framework-agnostic scroll utils', () => {
  it('computeScrollSpeed ramps linearly inside the edge zone and clamps to max speed', () => {
    // 贴近起始边：负向滚动，最大 -18。
    expect(computeScrollSpeed(100, 100, 500)).toBe(-18);
    // 边缘区内 87.5% 深度：ceil(0.875 * 18) = 16。
    expect(computeScrollSpeed(105, 100, 500)).toBe(-16);
    // 中间区域不滚动。
    expect(computeScrollSpeed(300, 100, 500)).toBe(0);
    // 贴近结束边：正向滚动。
    expect(computeScrollSpeed(495, 100, 500)).toBe(16);
    expect(computeScrollSpeed(500, 100, 500)).toBe(18);
    // 配置可覆盖感应区宽度与最大速度。
    expect(computeScrollSpeed(495, 100, 500, { edgeThreshold: 10, maxSpeed: 10 })).toBe(5);
    expect(computeScrollSpeed(500, 100, 500, { edgeThreshold: 10, maxSpeed: 10 })).toBe(10);
    expect(computeScrollSpeed(485, 100, 500, { edgeThreshold: 10, maxSpeed: 10 })).toBe(0);
  });

  it('normalizeScrollToBottomOffset only accepts finite non-negative values', () => {
    expect(normalizeScrollToBottomOffset(undefined)).toBe(DEFAULT_SCROLL_TO_BOTTOM_OFFSET);
    expect(normalizeScrollToBottomOffset(NaN)).toBe(DEFAULT_SCROLL_TO_BOTTOM_OFFSET);
    expect(normalizeScrollToBottomOffset(Infinity)).toBe(DEFAULT_SCROLL_TO_BOTTOM_OFFSET);
    expect(normalizeScrollToBottomOffset(-1)).toBe(DEFAULT_SCROLL_TO_BOTTOM_OFFSET);
    expect(normalizeScrollToBottomOffset(0)).toBe(0);
    expect(normalizeScrollToBottomOffset(80)).toBe(80);
  });

  it('resolveVirtualScrollScale uses identity mapping below max height and linear scaling for 1M rows', () => {
    const small = resolveVirtualScrollScale(47_000, 500);
    expect(small.isScaled).toBe(false);
    expect(small.domTotalHeight).toBe(47_000);
    expect(small.toVirtualOffset(1234)).toBe(1234);
    expect(small.toDomOffset(1234)).toBe(1234);
    expect(small.toRowVisualTop(940, 1234, 1234)).toBe(940);

    // 100 万行 × 47px = 47,000,000px，超出浏览器安全上限。
    const total = 47_000_000;
    const viewport = 600;
    const scaled = resolveVirtualScrollScale(total, viewport);
    expect(scaled.isScaled).toBe(true);
    expect(scaled.domTotalHeight).toBe(MAX_VIRTUAL_SCROLL_HEIGHT);
    expect(scaled.toVirtualOffset(0)).toBe(0);
    expect(scaled.toDomOffset(0)).toBe(0);
    expect(scaled.toVirtualOffset(scaled.maxDomScroll)).toBe(scaled.maxVirtualScroll);
    expect(scaled.toDomOffset(scaled.maxVirtualScroll)).toBe(scaled.maxDomScroll);

    // 滚到最底时最后一行精确贴合视口底边，不发生白屏或越界。
    const lastRowStart = total - 47;
    const lastRowVisualTop = scaled.toRowVisualTop(
      lastRowStart,
      scaled.maxDomScroll,
      scaled.maxVirtualScroll
    );
    expect(lastRowVisualTop).toBe(MAX_VIRTUAL_SCROLL_HEIGHT - 47);

    // 中点位置：当前行与 domScrollTop 精确对齐。
    const midDom = scaled.maxDomScroll / 2;
    const midVirtual = scaled.toVirtualOffset(midDom);
    expect(scaled.toRowVisualTop(midVirtual, midDom, midVirtual)).toBeCloseTo(midDom, 6);
  });

  it('computeDirectionalVirtualRange biases overscan ahead of scroll direction', () => {
    const idle = computeDirectionalVirtualRange(
      { startIndex: 100, endIndex: 110, overscan: 12, count: 1000 },
      null,
      false
    );
    expect(idle[0]).toBe(88);
    expect(idle.at(-1)).toBe(122);

    const forward = computeDirectionalVirtualRange(
      { startIndex: 100, endIndex: 110, overscan: 12, count: 1000 },
      'forward',
      true
    );
    expect(forward[0]).toBe(97); // behind = ceil(12 * 0.25) = 3
    expect(forward.at(-1)).toBe(128); // ahead = ceil(12 * 1.5) = 18

    const backward = computeDirectionalVirtualRange(
      { startIndex: 100, endIndex: 110, overscan: 12, count: 1000 },
      'backward',
      true
    );
    expect(backward[0]).toBe(82);
    expect(backward.at(-1)).toBe(113);
  });

  it('createVirtualRowPool reuses offscreen slots without churning surviving rows', () => {
    const pool = createVirtualRowPool<{ id: string }>('row');

    const frame1 = pool.sync([{ id: 'r0' }, { id: 'r1' }, { id: 'r2' }, { id: 'r3' }], (r) => r.id);
    expect(frame1.map((s) => [s.slotKey, s.itemKey])).toEqual([
      ['row-0', 'r0'],
      ['row-1', 'r1'],
      ['row-2', 'r2'],
      ['row-3', 'r3'],
    ]);

    // 向下滚动 2 行：r2/r3 锁定原槽位，r4/r5 复用刚离屏的 row-0/row-1（0 新增槽位）。
    const frame2 = pool.sync([{ id: 'r2' }, { id: 'r3' }, { id: 'r4' }, { id: 'r5' }], (r) => r.id);
    expect(frame2.map((s) => [s.slotKey, s.itemKey])).toEqual([
      ['row-0', 'r4'],
      ['row-1', 'r5'],
      ['row-2', 'r2'],
      ['row-3', 'r3'],
    ]);

    // 数据收缩为 2 行：丢弃多余槽位，避免残留空 DOM 行。
    const frame3 = pool.sync([{ id: 'r2' }, { id: 'r9' }], (r) => r.id);
    expect(frame3).toHaveLength(2);
    expect(frame3.find((s) => s.itemKey === 'r2')?.slotKey).toBe('row-2');
    expect(pool.sync([], (r) => r.id)).toEqual([]);
  });

  it('parseDelimitedGrid parses TSV matrices, quotes, multiline cells, and round-trips serializer', () => {
    expect(parseDelimitedGrid('')).toEqual([]);
    expect(parseDelimitedGrid('a\tb\r\nc\td\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(parseDelimitedGrid('"line1\nline2"\t"say ""hi"""\nplain\t42')).toEqual([
      ['line1\nline2', 'say "hi"'],
      ['plain', '42'],
    ]);

    const matrix = [
      ['Alice', 'Engineer', 'Note\nwith newline'],
      ['Bob', 'Say "hello"', '100'],
    ];
    const tsv = serializeDelimitedRows(matrix, { delimiter: '\t', preventFormulaInjection: false });
    expect(parseDelimitedGrid(tsv)).toEqual(matrix);
  });
});
