import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { nextTick, reactive, type App } from 'vue';
import { mountSTable } from '../helpers';
import type { STableColumn, STableRowOrderChangeEvent } from '../../types';

interface Row {
  id: number;
  name: string;
}

let app: App | null = null;
let host: HTMLElement | null = null;

const columns: STableColumn<Row>[] = [
  { accessorKey: 'id', header: 'ID' },
  { accessorKey: 'name', header: 'Name' },
];

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
});

describe('行拖拽排', () => {
  it('客户端分页后使用可见索引拖拽，并保留完整数据', async () => {
    const dataSource: Row[] = Array.from({ length: 5 }, (_, index) => ({
      id: index + 1,
      name: `row-${index + 1}`,
    }));
    const events: Array<{ dataSource: Row[]; fromIndex: number; toIndex: number }> = [];
    const dataUpdates: Row[][] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowDrag: true,
      pagination: { defaultCurrent: 2, defaultPageSize: 2 },
      'onUpdate:dataSource': (value: Row[]) => dataUpdates.push(value),
      onRowOrderChange: (payload: { dataSource: Row[]; fromIndex: number; toIndex: number }) =>
        events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    expect(rows.map((row) => row.dataset.rowKey)).toEqual(['3', '4']);

    const firstHandle = rows[0]!.querySelector<HTMLElement>('.s-table-drag-handle')!;
    expect(firstHandle.querySelectorAll('svg.s-table-icon > circle')).toHaveLength(6);
    firstHandle.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();

    expect(events).toHaveLength(1);
    expect(events[0]!.fromIndex).toBe(0);
    expect(events[0]!.toIndex).toBe(1);
    expect(events[0]!.dataSource.map((row) => row.id)).toEqual([1, 2, 4, 3, 5]);
    expect(dataUpdates.at(-1)?.map((row) => row.id)).toEqual([1, 2, 4, 3, 5]);
  });

  it('多选拖拽一次收集来源索引并保持可见顺序', async () => {
    const dataSource: Row[] = Array.from({ length: 4 }, (_, index) => ({
      id: index + 1,
      name: `row-${index + 1}`,
    }));
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowSelection: { type: 'checkbox' },
      defaultSelectedRowKeys: [2, 3],
      rowDrag: { multiple: true },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    const sourceRow = rows.find((row) => row.dataset.rowKey === '2')!;
    const targetRow = rows.find((row) => row.dataset.rowKey === '4')!;
    sourceRow
      .querySelector<HTMLElement>('.s-table-drag-handle')!
      .dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    targetRow.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    targetRow.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();

    expect(events).toHaveLength(1);
    expect(events[0]!.fromIndices).toEqual([1, 2]);
    expect(events[0]!.rowKeys).toEqual([2, 3]);
    expect(events[0]!.dataSource.map((row) => row.id)).toEqual([1, 4, 2, 3]);
  });

  it('beforeDrop 接收到落点信息并可通过 Promise 取消移动', async () => {
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const calls: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ],
      rowKey: 'id',
      rowDrag: {
        beforeDrop: async (payload: STableRowOrderChangeEvent<Row>) => {
          calls.push(payload);
          return false;
        },
      },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
    rows[0]!
      .querySelector<HTMLElement>('.s-table-drag-handle')!
      .dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    vi.spyOn(rows[1]!, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      height: 100,
    } as DOMRect);
    rows[1]!.dispatchEvent(
      new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: 90 })
    );
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      fromIndex: 0,
      toIndex: 1,
      position: 'after',
      targetRowKey: 2,
    });
    expect(calls[0]!.dataSource.map((row) => row.id)).toEqual([2, 1]);
    expect(events).toHaveLength(0);
  });

  it('多选拖拽高亮整个选中块，块内行不作为投放目标', async () => {
    const dataSource: Row[] = Array.from({ length: 4 }, (_, index) => ({
      id: index + 1,
      name: `row-${index + 1}`,
    }));
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowSelection: { type: 'checkbox' },
      defaultSelectedRowKeys: [2, 3],
      rowDrag: { multiple: true },
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const getRow = (key: string) =>
      host!.querySelector<HTMLElement>(`tbody tr.s-table-row[data-row-key="${key}"]`)!;
    const sourceRow = getRow('2');
    const sourcePeer = getRow('3');
    const targetRow = getRow('4');

    sourceRow
      .querySelector<HTMLElement>('.s-table-drag-handle')!
      .dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    await nextTick();

    expect(sourceRow.classList.contains('s-table-row-drag-source')).toBe(true);
    expect(sourcePeer.classList.contains('s-table-row-drag-source')).toBe(true);
    expect(sourceRow.classList.contains('s-table-row-drag-over')).toBe(false);
    expect(sourcePeer.classList.contains('s-table-row-drag-over')).toBe(false);

    sourcePeer.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(sourcePeer.classList.contains('s-table-row-drag-over')).toBe(false);

    targetRow.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(targetRow.classList.contains('s-table-row-drag-over')).toBe(true);
    expect(sourceRow.classList.contains('s-table-row-drag-over')).toBe(false);

    targetRow.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      expect(host!.querySelectorAll('.s-table-row-drag-source')).toHaveLength(0);
      expect(host!.querySelectorAll('.s-table-row-drag-over')).toHaveLength(0);
    });
  });

  it('行拖拽句柄按下时不启动单元格框选', async () => {
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: true,
      cellRangeSelection: {},
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const handle = host.querySelector<HTMLElement>('.s-table-drag-handle')!;
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    handle.dispatchEvent(event);
    await nextTick();

    expect(event.defaultPrevented).toBe(false);
    expect(host.querySelectorAll('.s-table-cell-range-selected')).toHaveLength(0);
  });

  it('树表 cell 框选下句柄点击不改变范围或焦点，仍派发事件', async () => {
    const onRowClick = vi.fn();
    const onCellClick = vi.fn();
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'parent', children: [{ id: 11, name: 'child' }] },
        { id: 2, name: 'other' },
      ],
      rowKey: 'id',
      tree: {},
      defaultExpandAllRows: true,
      rowDrag: true,
      cellRangeSelection: {},
      onRowClick,
      onCellClick,
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();
    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
    const cell = rows[2]!.querySelector<HTMLElement>('td[data-column-id="name"]')!;
    cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    cell.focus();
    await nextTick();
    const selected = [...host.querySelectorAll('.s-table-cell-range-selected')];
    expect(selected.length).toBeGreaterThan(0);
    onRowClick.mockClear();
    onCellClick.mockClear();
    const handle = rows[1]!.querySelector<HTMLElement>('.s-table-drag-handle')!;
    handle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await nextTick();
    expect([...host.querySelectorAll('.s-table-cell-range-selected')]).toEqual(selected);
    expect(document.activeElement).toBe(cell);
    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(onCellClick).toHaveBeenCalledTimes(1);
  });

  it.each(['before', 'after', 'inside'] as const)(
    '树表 %s 落点、预览与拒绝 drop 后清理',
    async (position) => {
      const beforeDrop = vi.fn(() => false);
      const mounted = mountSTable<Row>({
        columns,
        dataSource: [
          { id: 1, name: 'A' },
          { id: 2, name: 'B' },
        ],
        rowKey: 'id',
        tree: {},
        rowDrag: { allowTreeReparent: true, beforeDrop },
      });
      app = mounted.app;
      host = mounted.host;
      await nextTick();
      const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
      const setDragImage = vi.fn();
      const start = new Event('dragstart', { bubbles: true, cancelable: true });
      Object.defineProperty(start, 'dataTransfer', { value: { setDragImage } });
      rows[0]!.querySelector('.s-table-drag-handle')!.dispatchEvent(start);
      // 原生拖拽影像是隐藏的 1px 画布，可见预览由不透明浮层承担。
      expect((setDragImage.mock.calls[0]![0] as HTMLElement).tagName).toBe('CANVAS');
      const preview = document.querySelector<HTMLElement>('.s-table-drag-preview')!;
      expect(preview.textContent).toContain('1 · A');
      expect(preview.getAttribute('aria-hidden')).toBe('true');
      vi.spyOn(rows[1]!, 'getBoundingClientRect').mockReturnValue({
        top: 0,
        height: 100,
      } as DOMRect);
      const over = new MouseEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientY: position === 'before' ? 10 : position === 'after' ? 90 : 50,
      });
      rows[1]!.dispatchEvent(over);
      await nextTick();
      expect(rows[1]!.classList.contains(`s-table-row-drag-over-${position}`)).toBe(true);
      rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => expect(host!.querySelector('.s-table-row-drag-source')).toBeNull());
      expect(beforeDrop).toHaveBeenCalledWith(expect.objectContaining({ position }));
      expect(document.querySelector('.s-table-drag-preview')).toBeNull();
      expect(host.querySelector('.s-table-cell-range-selected')).toBeNull();
    }
  );

  it('排序激活时禁用手工行重排，避免视觉顺序dataSource 顺序错配', async () => {
    const sortableColumns: STableColumn<Row>[] = [
      { accessorKey: 'id', header: 'ID', sorter: true },
      { accessorKey: 'name', header: 'Name' },
    ];
    const events: unknown[] = [];
    const mounted = mountSTable<Row>({
      columns: sortableColumns,
      dataSource: [
        { id: 2, name: 'row-2' },
        { id: 1, name: 'row-1' },
      ],
      rowKey: 'id',
      rowDrag: true,
      onRowOrderChange: (payload: unknown) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    host.querySelector<HTMLElement>('.s-table-column-sorter')!.click();
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    const firstHandle = rows[0]!.querySelector<HTMLElement>('.s-table-drag-handle')!;
    expect(firstHandle.getAttribute('draggable')).toBe('false');
    expect(firstHandle.getAttribute('aria-disabled')).toBe('true');

    firstHandle.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();

    expect(events).toHaveLength(0);
  });

  it.each([
    {
      name: '分组',
      props: {
        columns: [
          { id: 'name', accessorKey: 'name', header: 'Name', groupable: true },
        ] as STableColumn<Row>[],
        defaultGroupBy: ['name'],
      },
    },
    {
      name: '固定行',
      props: { columns, defaultPinnedRowKeys: { top: [2] } },
    },
  ])('$name 激活时禁用行拖拽', async ({ props }) => {
    const mounted = mountSTable<Row>({
      ...props,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: true,
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const handles = [...host.querySelectorAll<HTMLElement>('.s-table-drag-handle')];
    expect(handles.length).toBeGreaterThan(0);
    expect(handles.every((handle) => handle.getAttribute('draggable') === 'false')).toBe(true);
  });

  it('canDrag 返回 false 时阻止行拖拽，允许时正常拖拽', async () => {
    const dataSource: Row[] = [
      { id: 1, name: 'row-1' },
      { id: 2, name: 'row-2' },
    ];
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const canDrag = vi.fn(({ record, index }: { record: Row; index: number }) => {
      expect(index).toBe(record.id - 1);
      return record.id !== 2;
    });
    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      rowDrag: { canDrag },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    const handle = (row: HTMLElement) => row.querySelector<HTMLElement>('.s-table-drag-handle')!;

    // 拒绝拖拽的行在渲染阶段即呈现禁用态。
    expect(handle(rows[1]!).classList.contains('s-table-drag-handle-disabled')).toBe(true);
    expect(handle(rows[1]!).getAttribute('draggable')).toBe('false');
    expect(handle(rows[1]!).getAttribute('aria-disabled')).toBe('true');
    expect(handle(rows[0]!).classList.contains('s-table-drag-handle-disabled')).toBe(false);
    expect(handle(rows[0]!).getAttribute('draggable')).toBe('true');

    const blocked = new Event('dragstart', { bubbles: true, cancelable: true });
    handle(rows[1]!).dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    expect(canDrag).toHaveBeenCalledWith({ record: dataSource[1], index: 1 });

    // 未进入拖拽态时，后续 dragover/drop 不应产生重排。
    rows[0]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[0]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(events).toHaveLength(0);

    const allowed = new Event('dragstart', { bubbles: true, cancelable: true });
    handle(rows[0]!).dispatchEvent(allowed);
    expect(allowed.defaultPrevented).toBe(false);
    expect(canDrag).toHaveBeenLastCalledWith({ record: dataSource[0], index: 0 });

    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(events).toHaveLength(1);
    expect(events[0]!.dataSource.map((row) => row.id)).toEqual([2, 1]);
  });

  it('rowDrag 函数形式按行控制拖拽', async () => {
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: ({ record }: { record: Row }) => record.id !== 2,
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    const blocked = new Event('dragstart', { bubbles: true, cancelable: true });
    rows[1]!.querySelector<HTMLElement>('.s-table-drag-handle')!.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    expect(events).toHaveLength(0);
  });

  it('trigger=row 时同样受 canDrag 与排序状态约束', async () => {
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: { trigger: 'row', canDrag: () => false },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    expect(rows.every((row) => row.classList.contains('s-table-row-drag-disabled'))).toBe(true);
    expect(rows.every((row) => row.getAttribute('draggable') === null)).toBe(true);
    const blocked = new Event('dragstart', { bubbles: true, cancelable: true });
    rows[0]!.querySelector('td[data-column-id="name"]')!.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);

    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(events).toHaveLength(0);
  });

  it('trigger=row 时整行可拖，交互控件除外', async () => {
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: { trigger: 'row' },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    expect(rows[0]!.getAttribute('draggable')).toBe('true');

    const start = new Event('dragstart', { bubbles: true, cancelable: true });
    rows[0]!.querySelector('td[data-column-id="name"]')!.dispatchEvent(start);
    expect(start.defaultPrevented).toBe(false);
    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await nextTick();
    expect(events).toHaveLength(1);
  });

  it('非本表行拖拽经过时不阻止默认行为，也不读取行布局', async () => {
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: true,
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const row = host.querySelector<HTMLElement>('tbody tr.s-table-row')!;
    const readLayout = vi.spyOn(row, 'getBoundingClientRect');
    const event = new Event('dragover', { bubbles: true, cancelable: true });
    row.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(readLayout).not.toHaveBeenCalled();
  });

  it('起拖后数据插入导致索引位移时仍按稳定行 ID 移动', async () => {
    const state = reactive({
      data: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
        { id: 3, name: 'C' },
      ] as Row[],
    });
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>(() => ({
      columns,
      dataSource: state.data,
      rowKey: 'id',
      rowDrag: true,
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const handle = host.querySelector<HTMLElement>(
      'tbody tr[data-row-key="2"] .s-table-drag-handle'
    )!;
    handle.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));

    state.data = [{ id: 0, name: 'X' }, ...state.data];
    await nextTick();
    const target = host.querySelector<HTMLElement>('tbody tr[data-row-key="3"]')!;
    target.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    target.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(events).toHaveLength(1));

    expect(events[0]!.rowKeys).toEqual([2]);
    expect(events[0]!.fromIndex).toBe(2);
    expect(events[0]!.dataSource.map((row) => row.id)).toEqual([0, 1, 3, 2]);
  });

  it('beforeDrop 等待期间启用排序后放弃提交', async () => {
    let instance: import('../../types').STableInstance<Row> | null = null;
    const events: STableRowOrderChangeEvent<Row>[] = [];
    let resolveDrop!: (accepted: boolean) => void;
    const mounted = mountSTable<Row>({
      columns: [
        { id: 'id', accessorKey: 'id', header: 'ID', sorter: true },
        { id: 'name', accessorKey: 'name', header: 'Name' },
      ],
      dataSource: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ],
      rowKey: 'id',
      rowDrag: {
        beforeDrop: () =>
          new Promise<boolean>((resolve) => {
            resolveDrop = resolve;
          }),
      },
      ref: (value: unknown) => {
        instance = value as import('../../types').STableInstance<Row>;
      },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.s-table-row')];
    rows[0]!
      .querySelector<HTMLElement>('.s-table-drag-handle')!
      .dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    instance!.setSorting([{ columnId: 'id', order: 'ascend' }]);
    await nextTick();

    resolveDrop(true);
    await Promise.resolve();
    await nextTick();
    expect(events).toEqual([]);
  });

  it('多选拖拽块中任一行无权限时拒绝整块', async () => {
    const events: STableRowOrderChangeEvent<Row>[] = [];
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
        { id: 3, name: 'C' },
      ],
      rowKey: 'id',
      rowSelection: { type: 'checkbox' },
      defaultSelectedRowKeys: [1, 2],
      rowDrag: {
        multiple: true,
        canDrag: ({ record }: { record: Row }) => record.id !== 2,
      },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    } as never);
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const start = new Event('dragstart', { bubbles: true, cancelable: true });
    host
      .querySelector<HTMLElement>('tbody tr[data-row-key="1"] .s-table-drag-handle')!
      .dispatchEvent(start);
    expect(start.defaultPrevented).toBe(true);
    expect(events).toEqual([]);
  });

  it('异步 beforeDrop 等待期间数据变化时放弃过期行重排', async () => {
    const state = reactive({
      data: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ] as Row[],
    });
    const events: STableRowOrderChangeEvent<Row>[] = [];
    let resolveDrop!: (accepted: boolean) => void;
    const beforeDrop = () =>
      new Promise<boolean>((resolve) => {
        resolveDrop = resolve;
      });
    const mounted = mountSTable<Row>(() => ({
      columns,
      dataSource: state.data,
      rowKey: 'id',
      rowDrag: { beforeDrop },
      onRowOrderChange: (payload: STableRowOrderChangeEvent<Row>) => events.push(payload),
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    rows[0]!
      .querySelector<HTMLElement>('.s-table-drag-handle')!
      .dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));

    state.data = [...state.data, { id: 3, name: 'row-3' }];
    await nextTick();
    resolveDrop(true);
    await Promise.resolve();
    await nextTick();

    expect(events).toEqual([]);
    expect(state.data.map((row) => row.id)).toEqual([1, 2, 3]);
  });

  it('树形数据开启 rowDrag.multiple 时自动降级为单行拖拽', async () => {
    interface TreeRow extends Row {
      children?: TreeRow[];
    }
    const events: STableRowOrderChangeEvent<TreeRow>[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const mounted = mountSTable<TreeRow>({
        columns: [
          { id: 'id', accessorKey: 'id', header: 'ID' },
          { id: 'name', accessorKey: 'name', header: 'Name' },
        ],
        dataSource: [
          { id: 1, name: 'row-1', children: [{ id: 11, name: 'row-1-1' }] },
          { id: 2, name: 'row-2' },
          { id: 3, name: 'row-3' },
        ],
        rowKey: 'id',
        tree: { childrenColumnName: 'children' },
        rowSelection: { type: 'checkbox' },
        defaultSelectedRowKeys: [1, 2],
        rowDrag: { multiple: true },
        onRowOrderChange: (payload: STableRowOrderChangeEvent<TreeRow>) => events.push(payload),
      } as never);
      app = mounted.app;
      host = mounted.host;
      await nextTick();

      const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
      rows[0]!
        .querySelector<HTMLElement>('.s-table-drag-handle')!
        .dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
      rows[2]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
      rows[2]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
      await nextTick();

      expect(events).toHaveLength(1);
      expect(events[0]!.rowKeys).toEqual([1]);
    } finally {
      warn.mockRestore();
    }
  });

  it('异步 beforeDrop 确认期间 dragend 不会提前清除拖拽源高亮，完成后统一复位', async () => {
    let resolveDrop!: (accepted: boolean) => void;
    const beforeDrop = () =>
      new Promise<boolean>((resolve) => {
        resolveDrop = resolve;
      });
    const mounted = mountSTable<Row>({
      columns,
      dataSource: [
        { id: 1, name: 'row-1' },
        { id: 2, name: 'row-2' },
      ],
      rowKey: 'id',
      rowDrag: { beforeDrop },
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const rows = Array.from(host.querySelectorAll<HTMLElement>('tbody tr.s-table-row'));
    const handle = rows[0]!.querySelector<HTMLElement>('.s-table-drag-handle')!;
    handle.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    // 浏览器原生 DnD 会在 drop 启动异步确认后立刻派发 dragend。
    handle.dispatchEvent(new Event('dragend', { bubbles: true }));
    await nextTick();

    expect(host.querySelectorAll('.s-table-row-drag-source')).toHaveLength(1);

    resolveDrop(false);
    await vi.waitFor(() => {
      expect(host!.querySelectorAll('.s-table-row-drag-source')).toHaveLength(0);
    });
  });
});
