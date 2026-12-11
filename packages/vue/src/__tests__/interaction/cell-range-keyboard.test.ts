import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { nextTick, type App } from 'vue';
import { mountSTable } from '../helpers';
import type { STableColumn, STableInstance } from '../../types';

interface Row {
  id: number;
  name: string;
}

const columns: STableColumn<Row>[] = [
  { id: 'id', accessorKey: 'id', header: 'ID' },
  { id: 'name', accessorKey: 'name', header: 'Name' },
];

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

const mount = async (cellRangeSelection: Record<string, unknown> = {}) => {
  let instance: STableInstance<Row> | null = null;
  const mounted = mountSTable<Row>({
    columns,
    dataSource: [
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ],
    rowKey: 'id',
    cellRangeSelection,
    ref: (value: unknown) => {
      instance = value as STableInstance<Row>;
    },
  } as never);
  app = mounted.app;
  host = mounted.host;
  await nextTick();
  return instance!;
};

const cellAt = (rowIndex: number, columnIndex: number) =>
  host!.querySelector<HTMLElement>(
    `tbody td[data-row-index="${rowIndex}"][data-col-index="${columnIndex}"]`
  )!;

const mousedown = (cell: HTMLElement, init: MouseEventInit = {}) => {
  cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, ...init }));
  document.dispatchEvent(new MouseEvent('mouseup'));
};

describe('框选键盘与多区间 API', () => {
  it('Ctrl+A 全选当前行模型的单元格', async () => {
    const instance = await mount();
    const cell = host!.querySelector<HTMLElement>('tbody td[tabindex]')!;
    cell.focus();
    cell.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true })
    );
    await nextTick();

    expect(instance.getCellRange()).toEqual({
      startRow: 0,
      startCol: 0,
      endRow: 1,
      endCol: 1,
    });
  });

  it('setCellRange / addCellRange / getCellRanges / clearCellRange', async () => {
    const instance = await mount();

    expect(instance.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 })).toBe(true);
    await nextTick();
    expect(instance.getCellRanges()).toHaveLength(1);

    expect(instance.addCellRange({ startRow: 1, startCol: 0, endRow: 1, endCol: 0 })).toBe(true);
    await nextTick();
    expect(instance.getCellRanges()).toHaveLength(2);

    instance.clearCellRange(0);
    await nextTick();
    expect(instance.getCellRanges()).toHaveLength(1);

    instance.clearCellRange();
    await nextTick();
    expect(instance.getCellRanges()).toHaveLength(0);
  });

  it('focusCell 选中单个单元格', async () => {
    const instance = await mount();
    expect(instance.focusCell(1, 1)).toBe(true);
    await nextTick();
    expect(instance.getCellRange()).toEqual({
      startRow: 1,
      startCol: 1,
      endRow: 1,
      endCol: 1,
    });
  });

  it('Shift+Click 扩展区间，Ctrl+Click 追加区间', async () => {
    const instance = await mount();
    mousedown(cellAt(0, 0), { clientX: 0, clientY: 0 });
    await nextTick();
    mousedown(cellAt(1, 1), { shiftKey: true });
    await nextTick();

    expect(instance.getCellRange()).toEqual({
      startRow: 0,
      startCol: 0,
      endRow: 1,
      endCol: 1,
    });

    mousedown(cellAt(0, 1), { ctrlKey: true });
    await nextTick();
    expect(instance.getCellRanges()).toHaveLength(2);
  });

  it('方向键移动选区，Tab / Shift+Tab 移动到相邻单元格', async () => {
    const instance = await mount();
    const firstCell = cellAt(0, 0);
    mousedown(firstCell);
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });

    firstCell.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    );
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 1, endRow: 0, endCol: 1 });

    cellAt(0, 0).focus();
    cellAt(0, 0).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    );
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 1, endRow: 0, endCol: 1 });

    cellAt(0, 1).focus();
    cellAt(0, 1).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      })
    );
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
  });

  it('Shift+Click 后 DOM 焦点保持在锚点单元格', async () => {
    await mount();
    const anchor = cellAt(0, 0);
    const corner = cellAt(1, 1);
    anchor.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, shiftKey: true }));
    await nextTick();

    corner.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true, shiftKey: true })
    );
    document.dispatchEvent(new MouseEvent('mouseup'));
    corner.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, shiftKey: true }));
    await nextTick();

    expect(document.activeElement).toBe(anchor);
  });

  it('新拖拽框选在 mousedown 阶段即同步 DOM 焦点，松手落在表体外也不残留旧焦点', async () => {
    await mount();
    const oldCell = cellAt(0, 1);
    const newStart = cellAt(1, 0);
    const newEnd = cellAt(1, 1);

    oldCell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    oldCell.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await nextTick();
    expect(document.activeElement).toBe(oldCell);

    // 模拟在表体外松手（不触发 tbody click）：焦点仍应在 mousedown 时已切到新选区锚点。
    newStart.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    newEnd.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(document.activeElement).toBe(newStart);
  });

  it('Shift+方向键扩展后再按方向键移动时 DOM 焦点与选区保持同步', async () => {
    const instance = await mount();
    const start = cellAt(0, 0);
    mousedown(start);
    await nextTick();
    expect(document.activeElement).toBe(start);

    start.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      })
    );
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 1, endCol: 0 });
    expect(document.activeElement).toBe(start);

    start.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    );
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 1, endRow: 0, endCol: 1 });
    expect(document.activeElement).toBe(cellAt(0, 1));
  });

  it('Ctrl+Shift+方向键扩展到该方向最后一个单元格', async () => {
    const instance = await mount();
    mousedown(cellAt(0, 0));
    await nextTick();
    cellAt(0, 0).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      })
    );
    await nextTick();

    expect(instance.getCellRange()).toEqual({
      startRow: 0,
      startCol: 0,
      endRow: 1,
      endCol: 0,
    });
  });

  it('复制所有区间时为每个区间输出对应表头', async () => {
    const instance = await mount();
    instance.focusCell(0, 0);
    instance.addCellRange({ startRow: 1, startCol: 1, endRow: 1, endCol: 1 });
    expect(
      await instance.copyCellRange({ ranges: 'all', includeHeaders: true, writeToClipboard: false })
    ).toBe('ID\r\n1\r\n\r\nName\r\nb');
  });

  it('多区间复制保留 formatter 返回的空区间文本', async () => {
    const instance = await mount({
      formatRangeCellText: ({ columnIds }: { columnIds: string[] }) =>
        columnIds.includes('id') ? '' : '末项',
    });
    instance.focusCell(0, 0);
    instance.addCellRange({ startRow: 1, startCol: 1, endRow: 1, endCol: 1 });
    expect(await instance.copyCellRange({ ranges: 'all', writeToClipboard: false })).toBe(
      '\r\n\r\n末项'
    );
  });

  it('async clipboard 拒绝写入时回退到同步复制', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    try {
      const instance = await mount();
      instance.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });
      cellAt(0, 0).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true })
      );
      await Promise.resolve();
      await Promise.resolve();
      expect(writeText).toHaveBeenCalledWith('1\ta');
      expect(execCommand).toHaveBeenCalledWith('copy');
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard');
      Reflect.deleteProperty(document, 'execCommand');
    }
  });

  it('formatRangeCellText 覆盖复制文本', async () => {
    const instance = await mount({
      formatRangeCellText: ({ values }: { values: readonly (readonly unknown[])[] }) =>
        values.map((row) => row.join('|')).join(';'),
    });
    instance.setCellRange({ startRow: 0, startCol: 0, endRow: 1, endCol: 1 });
    const text = await instance.copyCellRange({ writeToClipboard: false });
    expect(text).toBe('1|a;2|b');
  });
});

describe('框选锚点与 DOM 焦点收敛', () => {
  it('直接 focus() 单元格后方向键以该格为基准移动', async () => {
    const instance = await mount();
    const first = cellAt(0, 0);
    first.focus();
    await nextTick();
    // focusin 已把锚点收敛到焦点格，方向键应相对该格移动而不是沿用旧选区。
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });

    instance.setCellRange({ startRow: 1, startCol: 1, endRow: 1, endCol: 1 });
    await nextTick();
    // 先移出焦点再重新聚焦，才能触发 focusin（对已聚焦元素调用 focus() 不会派发事件）。
    first.blur();
    first.focus();
    await nextTick();
    expect(instance.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
  });

  it('聚焦行内交互控件不会重置框选', async () => {
    const instance = await mount();
    instance.setCellRange({ startRow: 0, startCol: 0, endRow: 1, endCol: 1 });
    await nextTick();

    const button = document.createElement('button');
    cellAt(1, 0).appendChild(button);
    button.focus();
    await nextTick();

    expect(instance.getCellRange()).toEqual({
      startRow: 0,
      startCol: 0,
      endRow: 1,
      endCol: 1,
    });
  });
});
