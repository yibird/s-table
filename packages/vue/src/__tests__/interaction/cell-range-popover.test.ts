import { afterEach, describe, expect, it } from 'vite-plus/test';
import { createApp, h, nextTick, type App } from 'vue';
import STable from '../../STable.vue';
import type {
  STableCellRangePopoverSlotContext,
  STableColumn,
  STableContextMenuSlotContext,
  STableInstance,
} from '../../types';

interface Row {
  id: number;
  name: string;
  score: number;
}

const columns: STableColumn<Row>[] = [
  { id: 'id', accessorKey: 'id', header: 'ID' },
  { id: 'name', accessorKey: 'name', header: '姓名' },
  { id: 'score', accessorKey: 'score', header: '分数' },
];

const dataSource: Row[] = [
  { id: 1, name: '张三', score: 80 },
  { id: 2, name: '李四', score: 90 },
  { id: 3, name: '王五', score: 100 },
];

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

describe('#cellRangePopover 框选弹出层', () => {
  it('默认在拖拽完成且选中 ≥2 个业务格时弹出，拖拽期间隐藏，支持 close / clearRange 及补丁实时刷新', async () => {
    let instance: STableInstance<Row> | null = null;
    const popoverScopes: STableCellRangePopoverSlotContext<Row>[] = [];

    host = document.createElement('div');
    document.body.appendChild(host);
    app = createApp({
      render: () =>
        h(
          STable,
          {
            columns,
            dataSource,
            rowKey: 'id',
            cellRangeSelection: true,
            ref: (value: unknown) => {
              instance = value as STableInstance<Row>;
            },
          } as never,
          {
            cellRangePopover: (scope: STableCellRangePopoverSlotContext<Row>) => {
              popoverScopes.push(scope);
              const sum = scope.cells.reduce((acc, c) => acc + Number(c.value || 0), 0);
              return h('div', { 'data-testid': 'popover-body' }, `sum:${sum}`);
            },
          }
        ),
    });
    app.mount(host);
    await nextTick();

    const scoreCells = host.querySelectorAll<HTMLElement>('tbody td[data-column-id="score"]');

    // 单击 1 格：不满足默认 minCells=2，不显示弹出层
    scoreCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(document.querySelector('.s-table-cell-range-popover')).toBeNull();

    // 拖拽框选行 1–2 的 score 列：拖拽期间隐藏，松手后显示并展示最新计算结果
    scoreCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    scoreCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await nextTick();
    expect(document.querySelector('.s-table-cell-range-popover')).toBeNull();

    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    await nextTick();

    const popoverEl = document.querySelector('.s-table-cell-range-popover');
    expect(popoverEl).not.toBeNull();
    expect(popoverEl?.textContent).toBe('sum:170');
    const latest = popoverScopes.at(-1)!;
    expect(latest.range).toEqual({ startRow: 0, endRow: 1, startCol: 2, endCol: 2 });
    expect(latest.columnIds).toEqual(['score']);
    expect(latest.values).toEqual([[80], [90]]);

    // 写入未持久化补丁后弹出层实时更新数值
    instance!.applyCellPatches([{ rowKey: 1, values: { score: 110 } }]);
    await nextTick();
    expect(document.querySelector('.s-table-cell-range-popover')?.textContent).toBe('sum:200');

    // close() 关闭弹出层但不清空选区
    popoverScopes.at(-1)!.close();
    await nextTick();
    expect(document.querySelector('.s-table-cell-range-popover')).toBeNull();
    expect(instance!.getCellRange()).toEqual({ startRow: 0, endRow: 1, startCol: 2, endCol: 2 });

    // 重新选择新范围时自动恢复展示
    instance!.setCellRange({ startRow: 0, endRow: 2, startCol: 2, endCol: 2 });
    await nextTick();
    await nextTick();
    expect(document.querySelector('.s-table-cell-range-popover')?.textContent).toBe('sum:300');

    // clearRange() 同时清空选区与弹出层
    popoverScopes.at(-1)!.clearRange();
    await nextTick();
    expect(instance!.getCellRange()).toBeNull();
    expect(document.querySelector('.s-table-cell-range-popover')).toBeNull();
  });

  it('支持 popover.minCells=1，且与 #contextMenu 互斥不重叠', async () => {
    let instance: STableInstance<Row> | null = null;
    const menuScopes: STableContextMenuSlotContext<Row>[] = [];

    host = document.createElement('div');
    document.body.appendChild(host);
    app = createApp({
      render: () =>
        h(
          STable,
          {
            columns,
            dataSource,
            rowKey: 'id',
            cellRangeSelection: { popover: { placement: 'top', minCells: 1, offset: 6 } },
            ref: (value: unknown) => {
              instance = value as STableInstance<Row>;
            },
          } as never,
          {
            cellRangePopover: (scope: STableCellRangePopoverSlotContext<Row>) =>
              h('div', { 'data-testid': 'range-pop' }, `cells:${scope.cells.length}`),
            contextMenu: (scope: STableContextMenuSlotContext<Row>) => {
              menuScopes.push(scope);
              return h('div', { 'data-testid': 'row-ctx' }, 'menu');
            },
          }
        ),
    });
    app.mount(host);
    await nextTick();

    instance!.setCellRange({ startRow: 0, endRow: 0, startCol: 2, endCol: 2 });
    await nextTick();
    await nextTick();
    expect(document.querySelector('[data-testid="range-pop"]')?.textContent).toBe('cells:1');

    // 右键弹出 contextMenu 时，自动隐藏 cellRangePopover 防止叠层
    const row1Score = host.querySelector<HTMLElement>(
      'tbody tr.s-table-row[data-row-key="1"] td[data-column-id="score"]'
    )!;
    row1Score.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(document.querySelector('[data-testid="row-ctx"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="range-pop"]')).toBeNull();

    // 关闭右键菜单后，弹出层自动恢复
    menuScopes.at(-1)!.close();
    await nextTick();
    await nextTick();
    expect(document.querySelector('[data-testid="row-ctx"]')).toBeNull();
    expect(document.querySelector('[data-testid="range-pop"]')).not.toBeNull();
  });
});
