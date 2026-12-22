import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { createApp, defineComponent, h, nextTick, reactive, type App, type PropType } from 'vue';
import STable from '../../STable.vue';
import { mountSTable } from '../helpers';
import { SELECTION_COLUMN_ID } from '../../constants';
import type { STableCellRange, STableColumn, STableInstance, STableProps } from '../../types';
import { serializeRangeBlock } from '../../utils';

interface Row {
  id: number;
  name: string;
}

let app: App | null = null;
let host: HTMLElement | null = null;

const columns: STableColumn<Row>[] = [
  { id: 'id', accessorKey: 'id', header: 'ID' },
  { id: 'name', accessorKey: 'name', header: 'Name' },
];

const dataSource: Row[] = [
  { id: 1, name: 'A' },
  { id: 2, name: 'B' },
];

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

describe('cellRangeSelection', () => {
  it('复制表头只序列化文本，渲染函数或 VNode 回退为列 ID', () => {
    const result = serializeRangeBlock(
      { startRow: 0, startCol: 0, endRow: 0, endCol: 1 },
      ['name', 'score'],
      [['Ada', 99]],
      { includeHeaders: true },
      'api',
      (id) => (id === 'name' ? () => '姓名' : 42)
    );
    expect(result.text).toBe('name\t42\r\nAda\t99');
  });

  it('运行时启停框选仍保留简单单元格快路径，不受行级 v-memo 阻断', async () => {
    const state = reactive<{ enabled?: boolean }>({});
    const mounted = mountSTable<Row>(() => ({
      columns,
      dataSource,
      rowKey: 'id',
      cellRangeSelection: state.enabled ? {} : undefined,
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const firstCell = () => host!.querySelector<HTMLElement>('tbody td.s-table-cell')!;
    expect(firstCell().classList.contains('s-table-cell-range-selected')).toBe(false);

    state.enabled = true;
    await nextTick();
    const componentName = (
      firstCell() as HTMLElement & {
        __vueParentComponent?: { type?: { __name?: string } };
      }
    ).__vueParentComponent?.type?.__name;
    expect(componentName).not.toBe('BodyCell');
    firstCell().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await nextTick();
    expect(firstCell().classList.contains('s-table-cell-range-selected')).toBe(true);

    state.enabled = undefined;
    await nextTick();
    expect(firstCell().classList.contains('s-table-cell-range-selected')).toBe(false);
  });

  it('框选与行选择完全独立，不会改变 checkbox 选中状态', async () => {
    const updated = vi.fn();
    const selected = vi.fn();
    const rangeSelected = vi.fn();
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      selectedRowKeys: [2],
      rowSelection: { type: 'checkbox' },
      cellRangeSelection: true,
      'onUpdate:selectedRowKeys': updated,
      onSelectChange: selected,
      onCellRangeSelect: rangeSelected,
    });
    ({ app, host } = mounted);
    await nextTick();
    const cells = host.querySelectorAll('tbody td[data-column-id="id"]');
    cells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    cells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(rangeSelected).toHaveBeenCalledWith(
      { startRow: 0, startCol: 1, endRow: 1, endCol: 1 },
      dataSource
    );
    expect(host.querySelectorAll('.s-table-cell-range-selected')).toHaveLength(2);
    expect(updated).not.toHaveBeenCalled();
    expect(selected).not.toHaveBeenCalled();
    expect(host.querySelector('.s-table-row-selected')?.getAttribute('data-row-key')).toBe('2');
  });

  it('拖拽框选期间实时触发 cellRangeChange，松手时触发一次 cellRangeSelect', async () => {
    const changes: Array<STableCellRange | null> = [];
    const selects: Array<{ range: STableCellRange; count: number }> = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      cellRangeSelection: true,
      onCellRangeChange: (range: STableCellRange | null) => changes.push(range),
      onCellRangeSelect: (range: STableCellRange, rows: Row[]) =>
        selects.push({ range, count: rows.length }),
    } as never);
    ({ app, host } = mounted);
    await nextTick();

    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
    const r0c0 = rows[0]!.querySelector<HTMLElement>('td[data-column-id="id"]')!;
    const r0c1 = rows[0]!.querySelector<HTMLElement>('td[data-column-id="name"]')!;
    const r1c1 = rows[1]!.querySelector<HTMLElement>('td[data-column-id="name"]')!;

    r0c0.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    expect(changes).toEqual([{ startRow: 0, startCol: 0, endRow: 0, endCol: 0 }]);
    expect(selects).toHaveLength(0);

    r0c1.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    r1c1.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(changes).toEqual([
      { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
      { startRow: 0, startCol: 0, endRow: 0, endCol: 1 },
      { startRow: 0, startCol: 0, endRow: 1, endCol: 1 },
    ]);
    expect(selects).toHaveLength(0);

    document.dispatchEvent(new MouseEvent('mouseup'));
    expect(changes).toHaveLength(3);
    expect(selects).toEqual([
      { range: { startRow: 0, startCol: 0, endRow: 1, endCol: 1 }, count: 2 },
    ]);
  });

  it('右键点击选区内保持已有选区，点击选区外收敛到目标单格', async () => {
    let instance: STableInstance<Row> | null = null;
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      cellRangeSelection: true,
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
    } as never);
    ({ app, host } = mounted);
    await nextTick();

    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
    const r0c0 = rows[0]!.querySelector<HTMLElement>('td[data-column-id="id"]')!;
    const r0c1 = rows[0]!.querySelector<HTMLElement>('td[data-column-id="name"]')!;
    const r1c1 = rows[1]!.querySelector<HTMLElement>('td[data-column-id="name"]')!;

    r0c0.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    r0c1.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(instance!.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });

    // 右键按下与 contextmenu 落在已选区域内：不破坏原选区。
    r0c1.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 }));
    r0c1.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(instance!.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });

    // 右键落在选区外：收敛为目标单格。
    r1c1.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 }));
    r1c1.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(instance!.getCellRange()).toEqual({ startRow: 1, startCol: 1, endRow: 1, endCol: 1 });
  });

  it('整行拖拽与单元格框选互斥：trigger=row 时自动禁用框选', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const mounted = mountSTable<Row>({
        columns,
        dataSource,
        rowKey: 'id',
        rowDrag: { trigger: 'row' },
        cellRangeSelection: true,
      });
      ({ app, host } = mounted);
      await nextTick();

      const firstCell = host.querySelector<HTMLElement>('tbody td[data-column-id="id"]')!;
      firstCell.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })
      );
      document.dispatchEvent(new MouseEvent('mouseup'));
      await nextTick();

      expect(host.querySelectorAll('.s-table-cell-range-selected')).toHaveLength(0);
    } finally {
      warn.mockRestore();
    }
  });

  it('固定行使用 top/center/bottom 视觉顺序计算范围、记录和 mouseleave', async () => {
    const pinnedData: Row[] = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
      { id: 3, name: 'C' },
      { id: 4, name: 'D' },
    ];
    const selected: Array<{ range: STableCellRange; rows: Row[] }> = [];
    const leaves: number[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: pinnedData,
      rowKey: 'id',
      defaultPinnedRowKeys: { top: [3], bottom: [1] },
      cellRangeSelection: {},
      onCellRangeSelect: (range: STableCellRange, rows: Row[]) => selected.push({ range, rows }),
      onRowMouseLeave: ({ record }: { record: Row }) => leaves.push(record.id),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
    expect(rows.map((row) => row.dataset.rowKey)).toEqual(['3', '2', '4', '1']);
    rows[1]!
      .querySelector<HTMLElement>('td[data-column-id="name"]')!
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    rows[0]!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    await nextTick();

    expect(selected).toEqual([
      {
        range: { startRow: 1, startCol: 1, endRow: 1, endCol: 1 },
        rows: [{ id: 2, name: 'B' }],
      },
    ]);
    expect(leaves).toEqual([3]);
  });

  it('运行时启用再关闭固定行后恢复普通显示索引', async () => {
    let instance: STableInstance<Row> | undefined;
    const records: number[][] = [];
    const pinnedData: Row[] = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
      { id: 3, name: 'C' },
    ];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: pinnedData,
      rowKey: 'id',
      cellRangeSelection: {},
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
      onCellRangeSelect: (_range: STableCellRange, rows: Row[]) =>
        records.push(rows.map((row) => row.id)),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const clickRow = (key: number) => {
      const cell = host!.querySelector<HTMLElement>(
        `tbody tr[data-row-key="${key}"] td.s-table-cell`
      )!;
      cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      document.dispatchEvent(new MouseEvent('mouseup'));
    };
    clickRow(2);
    instance!.clearCellRange();
    instance!.pinRow(3, 'top');
    await nextTick();
    clickRow(2);
    instance!.clearCellRange();
    instance!.pinRow(3, false);
    await nextTick();
    clickRow(2);
    await nextTick();

    expect(records).toEqual([[2], [2], [2]]);
    expect(instance!.getCellRange()).toEqual({
      startRow: 1,
      startCol: 0,
      endRow: 1,
      endCol: 0,
    });
  });

  it('父组件重渲染并重建同 mode 配置对象时保留范围，公开清除会发null', async () => {
    const state = reactive({ bordered: false });
    const changes: Array<STableCellRange | null> = [];
    let instance: STableInstance<Row> | null = null;
    const mounted = mountSTable<Row>(
      () =>
        ({
          columns,
          dataSource,
          rowKey: 'id',
          bordered: state.bordered,
          // 每次父组件 render 都产生新对象，用于覆盖真实模板中的内联配置写法
          cellRangeSelection: {},
          ref: (value: unknown) => {
            instance = value as STableInstance<Row>;
          },
          onCellRangeChange: (range: STableCellRange | null) => changes.push(range),
        }) as never
    );
    app = mounted.app;
    host = mounted.host;
    await nextTick();
    // TanStack 首次构建 core row model 会用 microtask 执行一次初?auto-reset
    await Promise.resolve();

    const firstCell = host.querySelector<HTMLElement>('tbody tr.s-table-row td.s-table-cell')!;
    firstCell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    const selectedCount = () => host!.querySelectorAll('.s-table-cell-range-selected').length;
    expect(instance!.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
    const rangeSnapshot = instance!.getCellRange()!;
    rangeSnapshot.endCol = 1;
    expect(instance!.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
    expect(selectedCount()).toBe(1);

    state.bordered = true;
    await nextTick();
    expect(instance!.getCellRange()).toEqual({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
    expect(selectedCount()).toBe(1);
    expect(changes).toHaveLength(1);

    instance!.clearCellRange();
    await nextTick();
    expect(instance!.getCellRange()).toBeNull();
    expect(changes.at(-1)).toBeNull();

    firstCell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    instance!.clearCellRange();
    await nextTick();
    expect(instance!.getCellRange()).toBeNull();
  });

  it('dataSource 重建相同行集合时保留框选；行增删时清空并同步 null', async () => {
    const state = reactive<{ data: Row[] }>({ data: dataSource });
    const changes: Array<STableCellRange | null> = [];
    const mounted = mountSTable<Row>(
      () =>
        ({
          columns,
          dataSource: state.data,
          rowKey: 'id',
          cellRangeSelection: {},
          onCellRangeChange: (range: STableCellRange | null) => changes.push(range),
        }) as never
    );
    app = mounted.app;
    host = mounted.host;
    await nextTick();
    await Promise.resolve();

    const firstCell = host.querySelector<HTMLElement>('tbody tr.s-table-row td.s-table-cell')!;
    firstCell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(changes).toHaveLength(1);

    // 数据被重建（新数组引用）但行 key 集合未变：框选应保留，不派发清除。
    state.data = [...dataSource];
    await nextTick();
    expect(changes).toHaveLength(1);

    // 被框选的行被移除：key 集合变化，清空框选并同步 null。
    state.data = dataSource.slice(1);
    await nextTick();
    await Promise.resolve();
    expect(changes.at(-1)).toBeNull();
  });

  it('原生 copy 默认复制框选文本，监听器返回 false 时阻止写入', async () => {
    let blockCopy = false;
    let instance: STableInstance<Row> | null = null;
    const copyAttempts: Array<{ text: string; source: string }> = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      cellRangeSelection: {},
      onCellRangeCopy: (payload) => {
        copyAttempts.push({ text: payload.text, source: payload.source });
        return !blockCopy;
      },
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const row = host.querySelector<HTMLElement>('tbody tr.s-table-row')!;
    const cell = row.querySelector<HTMLElement>('td.s-table-cell')!;
    instance!.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });
    await nextTick();

    const dispatchCopy = () => {
      const setData = vi.fn();
      const event = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
      Object.defineProperty(event, 'clipboardData', { value: { setData } });
      cell.dispatchEvent(event);
      return { event, setData };
    };

    const allowed = dispatchCopy();
    expect(allowed.event.defaultPrevented).toBe(true);
    expect(allowed.setData).toHaveBeenCalledWith('text/plain', '1\tA');
    expect(copyAttempts).toEqual([{ text: '1\tA', source: 'clipboard' }]);

    const shortcut = new KeyboardEvent('keydown', {
      key: 'c',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    cell.dispatchEvent(shortcut);
    expect(shortcut.defaultPrevented).toBe(true);
    expect(copyAttempts.at(-1)).toEqual({ text: '1\tA', source: 'keyboard' });

    blockCopy = true;
    const blocked = dispatchCopy();
    expect(blocked.event.defaultPrevented).toBe(false);
    expect(blocked.setData).not.toHaveBeenCalled();
    expect(copyAttempts).toHaveLength(3);
  });

  it('包装组件直接透传复制 callback，保留 false 取消和原生复制默认行为', async () => {
    let instance: STableInstance<Row> | null = null;
    const cancel = vi.fn(() => false);
    const Wrapper = defineComponent({
      props: {
        onCellRangeCopy: Function as PropType<STableProps<Row>['onCellRangeCopy']>,
      },
      setup(props) {
        return () =>
          h(STable<Row>, {
            columns,
            dataSource,
            rowKey: 'id',
            cellRangeSelection: {},
            onCellRangeCopy: props.onCellRangeCopy,
            ref: (value: unknown) => {
              instance = value as STableInstance<Row>;
            },
          });
      },
    });
    host = document.createElement('div');
    document.body.append(host);
    app = createApp(Wrapper, { onCellRangeCopy: cancel });
    app.mount(host);
    await nextTick();
    instance!.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });
    await nextTick();
    const row = host.querySelector<HTMLElement>('tbody tr.s-table-row')!;
    const setData = vi.fn();
    const copy = new Event('copy', { bubbles: true, cancelable: true });
    Object.defineProperty(copy, 'clipboardData', { value: { setData } });
    row.querySelector('td')!.dispatchEvent(copy);
    expect(copy.defaultPrevented).toBe(false);
    expect(setData).not.toHaveBeenCalled();
    expect(await instance!.copyCellRange({ writeToClipboard: false })).toBe('');
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenLastCalledWith(
      expect.objectContaining({ source: 'api', text: '1\tA' })
    );
  });

  it('copyCellRange 被拒绝时返回空串，且不复制内部列', async () => {
    let instance: STableInstance<Row> | null = null;
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowSelection: { type: 'checkbox' },
      cellRangeSelection: {},
      onCellRangeCopy: () => false,
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    instance!.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });
    await nextTick();
    expect(await instance!.copyCellRange({ writeToClipboard: false })).toBe('');
  });

  it('选择列可参与框选，复制仍只输出业务列', async () => {
    let instance: STableInstance<Row> | null = null;
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowSelection: { type: 'checkbox' },
      cellRangeSelection: {},
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    // 选择列占据显示索引 0，业务列是 1..2；范围可以覆盖选择列。
    instance!.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 2 });
    await nextTick();
    const table = instance!.getTanStackTable();
    expect(table.getCellSelectionColumnIds()).toEqual([SELECTION_COLUMN_ID, 'id', 'name']);
    expect(table.getSelectedCellRangesData()).toEqual([[[undefined, 1, 'A']]]);
    expect(
      host.querySelector<HTMLElement>('tbody tr.s-table-row td[data-column-id="id"]')?.classList
    ).toContain('s-table-cell-range-selected');
    expect(
      host.querySelector<HTMLElement>(
        `tbody tr.s-table-row td[data-column-id="${SELECTION_COLUMN_ID}"]`
      )?.classList
    ).toContain('s-table-cell-range-selected');
    expect(instance!.getCellRange()).toEqual({
      startRow: 0,
      startCol: 0,
      endRow: 0,
      endCol: 2,
    });
    expect(await instance!.copyCellRange({ writeToClipboard: false })).toBe('1\tA');
  });

  it('复制默认转义公式注入前缀，翻页后清空已离开当前页的框选', async () => {
    const changes: Array<STableCellRange | null> = [];
    let instance: STableInstance<Row> | null = null;
    const rows = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: index === 0 ? '=CMD|calc' : `R${index + 1}`,
    }));
    const mounted = mountSTable<Row>({
      columns,
      dataSource: rows,
      rowKey: 'id',
      pagination: { defaultPageSize: 10 },
      cellRangeSelection: {},
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
      onCellRangeChange: (range: STableCellRange | null) => changes.push(range),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();
    await Promise.resolve();

    instance!.setCellRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 1 });
    await nextTick();
    expect(instance!.getCellRange()).not.toBeNull();

    const setData = vi.fn();
    const event = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, 'clipboardData', { value: { setData } });
    host.querySelector<HTMLElement>('tbody td.s-table-cell')!.dispatchEvent(event);
    expect(setData).toHaveBeenCalledWith('text/plain', "1\t'=CMD|calc");

    const raw = await instance!.copyCellRange({
      writeToClipboard: false,
      preventFormulaInjection: false,
    });
    expect(raw).toBe('1\t=CMD|calc');

    host.querySelector<HTMLElement>('.s-pagination-next')!.click();
    await nextTick();
    await Promise.resolve();
    expect(instance!.getCellRange()).toBeNull();
    expect(changes.at(-1)).toBeNull();
  });

  it('编辑输入区的原生 copy 不会被框选复制接管', async () => {
    const onCellRangeCopy = vi.fn();
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      cellRangeSelection: {},
      onCellRangeCopy,
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const row = host.querySelector<HTMLElement>('tbody tr.s-table-row')!;
    row.querySelector('td')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    const input = document.createElement('input');
    row.querySelector('td')!.append(input);
    const event = new Event('copy', { bubbles: true, cancelable: true });
    input.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(onCellRangeCopy).not.toHaveBeenCalled();
  });

  it('默认（false，对齐 Surely Vue）框选任何列（含选择列）均不改变 Checkbox 行选中状态', async () => {
    const selectedKeys = reactive<{ value: Array<string | number> }>({ value: [2] });
    const updated = vi.fn((keys: Array<string | number>) => {
      selectedKeys.value = keys;
    });
    const mounted = mountSTable<Row>(() => ({
      columns,
      dataSource,
      rowKey: 'id',
      selectedRowKeys: selectedKeys.value,
      rowSelection: { type: 'checkbox' },
      cellRangeSelection: true,
      'onUpdate:selectedRowKeys': updated,
    }));
    ({ app, host } = mounted);
    await nextTick();

    const selCells = host.querySelectorAll(`tbody td[data-column-id="${SELECTION_COLUMN_ID}"]`);
    const idCells = host.querySelectorAll('tbody td[data-column-id="id"]');
    selCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    idCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(updated).not.toHaveBeenCalled();
    expect(selectedKeys.value).toEqual([2]);
  });

  it('Ctrl/Cmd + 点击/拖拽始终追加独立 include 区间，并按重叠层数叠加类名与保留独立外框', async () => {
    let instance: STableInstance<Row> | null = null;
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
        { id: 3, name: 'C' },
      ],
      rowKey: 'id',
      cellRangeSelection: true,
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
    } as never);
    ({ app, host } = mounted);
    await nextTick();

    const idCells = host.querySelectorAll('tbody td[data-column-id="id"]');
    const nameCells = host.querySelectorAll('tbody td[data-column-id="name"]');

    // 第一个区间：行 0-1，列 0-1
    idCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    nameCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    // Ctrl+拖拽在已选格 (1, 0) 内开始并延展到 (2, 1)：应追加 include 区间而非 exclude 挖洞
    idCells[1]!.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    nameCells[2]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, ctrlKey: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(instance!.getCellRanges()).toHaveLength(2);
    // 重叠区域 (1, 0) 应叠加 level-2 底色且保留两个区间各自的 top/bottom 边框
    expect(idCells[1]!.classList).toContain('s-table-cell-range-selected');
    expect(idCells[1]!.classList).toContain('s-table-cell-range-selected-2');
    expect(idCells[1]!.classList).toContain('s-table-cell-range-edge-top');
    expect(idCells[1]!.classList).toContain('s-table-cell-range-edge-bottom');
    // Escape 不清空选区
    idCells[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(instance!.getCellRanges()).toHaveLength(2);
    // Ctrl+mousedown 阻断默认行为后仍需把 DOM 焦点同步到目标单元格，保证后续键盘操作可用
    expect(document.activeElement).toBe(idCells[1]);
  });

  it('Ctrl/Cmd + 拖拽序号列会追加并延展独立 include 区间，不会清空已有选区', async () => {
    let instance: STableInstance<Row> | null = null;
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
        { id: 3, name: 'C' },
      ],
      rowKey: 'id',
      seq: true,
      cellRangeSelection: true,
      ref: (value: unknown) => {
        instance = value as STableInstance<Row>;
      },
    } as never);
    ({ app, host } = mounted);
    await nextTick();

    const seqCells = host.querySelectorAll(
      'tbody td[data-column-id="S_TABLE_INTERNAL_COLUMN__SEQ"]'
    );
    // 先选中第 1 行
    seqCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(instance!.getCellRanges()).toHaveLength(1);

    // Ctrl+拖拽第 2–3 行序号列：应保留第 1 行并追加第 2–3 行区间
    seqCells[1]!.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    seqCells[2]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, ctrlKey: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    const ranges = instance!.getCellRanges();
    expect(ranges).toHaveLength(2);
    expect(ranges[0]).toMatchObject({ startRow: 0, endRow: 0 });
    expect(ranges[1]).toMatchObject({ startRow: 1, endRow: 2 });
  });

  it('显式配置 toggleRowSelection 为 selectionColumn 时框选覆盖选择列按行翻转 Checkbox 选中状态，跳过禁用行且单次点击 Checkbox 不重复翻转', async () => {
    const fourRows: Row[] = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
      { id: 3, name: 'C' },
      { id: 4, name: 'D' },
    ];
    const selectedKeys = reactive<{ value: Array<string | number> }>({ value: [2] });
    const updated = vi.fn((keys: Array<string | number>) => {
      selectedKeys.value = keys;
    });
    const mounted = mountSTable<Row>(() => ({
      columns,
      dataSource: fourRows,
      rowKey: 'id',
      selectedRowKeys: selectedKeys.value,
      rowSelection: {
        type: 'checkbox',
        getCheckboxProps: (record) => ({ disabled: record.id === 3 }),
      },
      cellRangeSelection: { toggleRowSelection: 'selectionColumn' },
      'onUpdate:selectedRowKeys': updated,
    }));
    ({ app, host } = mounted);
    await nextTick();

    const selCells = host.querySelectorAll(`tbody td[data-column-id="${SELECTION_COLUMN_ID}"]`);
    const idCells = host.querySelectorAll('tbody td[data-column-id="id"]');
    // 拖拽框选行 1–4（覆盖选择列与 ID 列）：行 1 选中、行 2 取消选中、行 3 禁用跳过、行 4 选中
    selCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    idCells[3]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(updated).toHaveBeenCalledTimes(1);
    expect(selectedKeys.value).toEqual([1, 4]);

    // 再次框选行 1–2 的选择列：行 1 取消选中、行 2 选中
    selCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    selCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();

    expect(updated).toHaveBeenCalledTimes(2);
    expect(selectedKeys.value).toEqual([2, 4]);

    // 直接点击 Checkbox 标签仅触发 Checkbox 自身切换一次，不触发框选二次翻转
    const row1Checkbox = selCells[0]!.querySelector<HTMLElement>('.s-checkbox-wrapper')!;
    row1Checkbox.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    row1Checkbox.click();
    await nextTick();

    expect(updated).toHaveBeenCalledTimes(3);
    expect(selectedKeys.value).toEqual([1, 2, 4]);
  });

  it('toggleRowSelection 为 true 时框选任意多格业务列均翻转行选中，单击单格不翻转', async () => {
    const selectedKeys = reactive<{ value: Array<string | number> }>({ value: [] });
    const updated = vi.fn((keys: Array<string | number>) => {
      selectedKeys.value = keys;
    });
    const mounted = mountSTable<Row>(() => ({
      columns,
      dataSource,
      rowKey: 'id',
      selectedRowKeys: selectedKeys.value,
      rowSelection: { type: 'checkbox' },
      cellRangeSelection: { toggleRowSelection: true },
      'onUpdate:selectedRowKeys': updated,
    }));
    ({ app, host } = mounted);
    await nextTick();

    const idCells = host.querySelectorAll('tbody td[data-column-id="id"]');
    const nameCells = host.querySelectorAll('tbody td[data-column-id="name"]');

    // 单击单个业务单元格仅聚焦，不翻转行勾选
    idCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(updated).not.toHaveBeenCalled();

    // 框选行 1–2 的业务列 → 两行均选中
    idCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    idCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(selectedKeys.value).toEqual([1, 2]);

    // 同行横向框选两列 → 仅行 1 取消选中，行 2 保持选中
    idCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    nameCells[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(selectedKeys.value).toEqual([2]);
  });

  it('toggleRowSelection 为 false 或 radio 模式下框选不改变行选中状态', async () => {
    const updatedDisabled = vi.fn();
    const mountedDisabled = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowSelection: { type: 'checkbox' },
      cellRangeSelection: { toggleRowSelection: false },
      'onUpdate:selectedRowKeys': updatedDisabled,
    });
    ({ app, host } = mountedDisabled);
    await nextTick();

    const selCells = host.querySelectorAll(`tbody td[data-column-id="${SELECTION_COLUMN_ID}"]`);
    selCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    selCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(updatedDisabled).not.toHaveBeenCalled();

    app.unmount();
    host.remove();

    const updatedRadio = vi.fn();
    const mountedRadio = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowSelection: { type: 'radio' },
      cellRangeSelection: { toggleRowSelection: true },
      'onUpdate:selectedRowKeys': updatedRadio,
    });
    ({ app, host } = mountedRadio);
    await nextTick();

    const radioSelCells = host.querySelectorAll(
      `tbody td[data-column-id="${SELECTION_COLUMN_ID}"]`
    );
    radioSelCells[0]!.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    );
    radioSelCells[1]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(updatedRadio).not.toHaveBeenCalled();
  });
});
