import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { h, nextTick, ref, shallowRef, type App } from 'vue';
import { SEQ_COLUMN_ID } from '../../constants';
import type { STableColumn, STableEditPatch, STableInstance } from '../../types';
import { mountSTable } from '../helpers';

interface Employee {
  id: number;
  name: string;
  score: number;
  note?: string;
}

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
  vi.restoreAllMocks();
});

const createPasteEvent = (text: string): ClipboardEvent => {
  const event = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, 'clipboardData', {
    value: {
      getData: (type: string) => (type === 'text/plain' ? text : ''),
    },
  });
  return event;
};

describe('高性能单元格编辑与 O(1) Patch Store', () => {
  it('updateMode=patch 即时刷新纯文本与自定义单元格且不重建 coreRowModel', async () => {
    const tableRef = ref<STableInstance<Employee>>();
    const patches: STableEditPatch<Employee>[] = [];
    const dataSource = shallowRef<Employee[]>([
      { id: 1, name: 'Ada', score: 90 },
      { id: 2, name: 'Grace', score: 85 },
    ]);
    const columns: STableColumn<Employee>[] = [
      { id: 'id', accessorKey: 'id', header: 'ID' },
      { id: 'name', accessorKey: 'name', header: 'Name', editable: true },
      {
        id: 'score',
        accessorKey: 'score',
        header: 'Score',
        editable: true,
        editor: 'number',
        cell: ({ getValue, row }) => h('strong', `${row.original.name}:${getValue()}`),
      },
    ];
    const mounted = mountSTable<Employee>(() => ({
      columns,
      dataSource: dataSource.value,
      rowKey: 'id',
      cellRangeSelection: true,
      editConfig: { trigger: 'manual', updateMode: 'patch' },
      ref: tableRef,
      onEditPatch: (patch: STableEditPatch<Employee>) => patches.push(patch),
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const coreModelBefore = tableRef.value!.getTanStackTable().getCoreRowModel();

    expect(tableRef.value!.startCellEdit(1, 'name')).toBe(true);
    tableRef.value!.setEditValue('name', 'Ada Lovelace');
    expect(await tableRef.value!.commitEdit()).toBe(true);
    await nextTick();

    // 不重建 coreRowModel，也不修改原始数据源。
    expect(tableRef.value!.getTanStackTable().getCoreRowModel()).toBe(coreModelBefore);
    expect(dataSource.value[0]!.name).toBe('Ada');
    expect(patches).toHaveLength(1);

    // 纯文本列与自定义 cell 列均即时反映最新补丁值，并标注脏单元格类。
    const nameCell = host.querySelector<HTMLElement>(
      'td[data-row-index="0"][data-column-id="name"]'
    )!;
    const scoreCell = host.querySelector<HTMLElement>(
      'td[data-row-index="0"][data-column-id="score"]'
    )!;
    expect(nameCell.textContent?.trim()).toBe('Ada Lovelace');
    expect(nameCell.classList.contains('s-table-cell-dirty')).toBe(true);
    expect(scoreCell.textContent?.trim()).toBe('Ada Lovelace:90');

    // 查询、导出、复制与二次编辑均透明读取补丁值。
    expect(tableRef.value!.getRowByKey(1)?.name).toBe('Ada Lovelace');
    expect(tableRef.value!.getAllData()[0]?.name).toBe('Ada Lovelace');
    expect(tableRef.value!.exportCsv({ includeHeaders: false })).toContain('Ada Lovelace');
    tableRef.value!.setCellRange({ startRow: 0, startCol: 1, endRow: 0, endCol: 1 });
    expect(await tableRef.value!.copyCellRange({ writeToClipboard: false })).toBe('Ada Lovelace');

    expect(tableRef.value!.startCellEdit(1, 'name')).toBe(true);
    expect(tableRef.value!.getEditing()?.values.name).toBe('Ada Lovelace');
    tableRef.value!.cancelEdit();

    // 脏数据查询、外部 applyCellPatches 与清理。
    expect(tableRef.value!.getDirtyChanges()).toHaveLength(1);
    expect(tableRef.value!.applyCellPatches([{ rowKey: 2, values: { score: 99 } }])).toBe(1);
    await nextTick();
    expect(tableRef.value!.getDirtyChanges()).toHaveLength(2);
    expect(
      host.querySelector('td[data-row-index="1"][data-column-id="score"]')?.textContent?.trim()
    ).toBe('Grace:99');

    tableRef.value!.clearDirtyChanges([1]);
    await nextTick();
    expect(nameCell.textContent?.trim()).toBe('Ada');
    expect(nameCell.classList.contains('s-table-cell-dirty')).toBe(false);
    expect(tableRef.value!.getDirtyChanges()).toHaveLength(1);

    // 父层替换 dataSource 自动清空剩余脏补丁。
    dataSource.value = dataSource.value.map((row) => ({ ...row }));
    await nextTick();
    expect(tableRef.value!.getDirtyChanges()).toEqual([]);
  });

  it('敲字更新草稿时不触发其他行渲染或 rowClassName 重算，且展示态 0 编辑器实例', async () => {
    const tableRef = ref<STableInstance<Employee>>();
    const rowClassSpy = vi.fn(() => '');
    const customCellSpy = vi.fn(({ getValue }: { getValue: () => unknown }) => String(getValue()));
    const columns: STableColumn<Employee>[] = [
      { id: 'id', accessorKey: 'id', header: 'ID', cell: customCellSpy },
      { id: 'name', accessorKey: 'name', header: 'Name', editable: true },
      { id: 'score', accessorKey: 'score', header: 'Score', editable: true, editor: 'number' },
    ];
    const mounted = mountSTable<Employee>({
      columns,
      dataSource: [
        { id: 1, name: 'Ada', score: 90 },
        { id: 2, name: 'Grace', score: 85 },
        { id: 3, name: 'Linus', score: 88 },
      ],
      rowKey: 'id',
      rowClassName: rowClassSpy,
      editConfig: { trigger: 'manual' },
      ref: tableRef,
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    // 展示态 0 个编辑器 DOM。
    expect(host.querySelectorAll('.s-table-cell-editor')).toHaveLength(0);

    expect(tableRef.value!.startCellEdit(1, 'name')).toBe(true);
    await nextTick();
    expect(host.querySelectorAll('.s-table-cell-editor')).toHaveLength(1);

    rowClassSpy.mockClear();
    customCellSpy.mockClear();

    const input = host.querySelector<HTMLInputElement>('.s-table-cell-editor')!;
    for (const nextValue of ['A', 'Ad', 'Ada', 'Ada ', 'Ada L']) {
      input.value = nextValue;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();
    }

    // 连续敲字 5 次：Body 行列表与其他单元格渲染函数均 0 重算。
    expect(rowClassSpy).not.toHaveBeenCalled();
    expect(customCellSpy).not.toHaveBeenCalled();
    expect(tableRef.value!.getEditing()?.values.name).toBe('Ada L');
  });

  it('校验失败在活动编辑器上展示无障碍错误气泡，再次输入自动消除', async () => {
    const tableRef = ref<STableInstance<Employee>>();
    const mounted = mountSTable<Employee>({
      columns: [
        { id: 'id', accessorKey: 'id', header: 'ID' },
        { id: 'name', accessorKey: 'name', header: 'Name', editable: true },
      ],
      dataSource: [{ id: 1, name: 'Ada', score: 90 }],
      rowKey: 'id',
      editConfig: {
        trigger: 'manual',
        validate: (values) => (String(values.name ?? '').trim() ? true : '姓名不能为空'),
      },
      ref: tableRef,
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    tableRef.value!.startCellEdit(1, 'name');
    await nextTick();
    tableRef.value!.setEditValue('name', '   ');
    expect(await tableRef.value!.commitEdit()).toBe(false);
    await nextTick();

    const input = host.querySelector<HTMLInputElement>('.s-table-cell-editor')!;
    const alert = host.querySelector<HTMLElement>('.s-table-cell-editor-error[role="alert"]')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(alert.textContent?.trim()).toBe('姓名不能为空');
    // 校验气泡挂载在 .s-table 根节点，避免被虚拟行 contain:layout 或 ellipsis overflow:hidden 裁切
    expect(alert.parentElement?.classList.contains('s-table')).toBe(true);

    tableRef.value!.setEditValue('name', 'Grace');
    await nextTick();
    expect(host.querySelector('.s-table-cell-editor-error')).toBeNull();
  });

  it('支持电子表格键盘编辑：F2/直接输入进入编辑、Enter 下移、Tab 跳可编辑列、Delete 批量清空', async () => {
    const tableRef = ref<STableInstance<Employee>>();
    const dataSource = shallowRef<Employee[]>([
      { id: 1, name: 'Ada', score: 90 },
      { id: 2, name: 'Grace', score: 85 },
    ]);
    const mounted = mountSTable<Employee>(() => ({
      columns: [
        { id: 'id', accessorKey: 'id', header: 'ID' },
        { id: 'name', accessorKey: 'name', header: 'Name', editable: true },
        { id: 'score', accessorKey: 'score', header: 'Score', editable: true, editor: 'number' },
      ],
      dataSource: dataSource.value,
      rowKey: 'id',
      cellRangeSelection: true,
      editConfig: { updateMode: 'patch' },
      ref: tableRef,
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    // 1. 直接输入可见字符进入编辑并覆写草稿。
    const r0Name = host.querySelector<HTMLElement>(
      'td[data-row-index="0"][data-column-id="name"]'
    )!;
    r0Name.focus();
    r0Name.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Z', bubbles: true, cancelable: true })
    );
    await nextTick();
    expect(tableRef.value!.getEditing()?.values.name).toBe('Z');

    // 2. Tab 提交并直接跳到同行下一个可编辑列（score）进入编辑。
    const input1 = host.querySelector<HTMLInputElement>('.s-table-cell-editor')!;
    input1.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    );
    await vi.waitFor(() => expect(tableRef.value!.getEditing()?.columnId).toBe('score'));
    expect(tableRef.value!.getRowByKey(1)?.name).toBe('Z');

    // 3. Enter 提交并将焦点下移到第 2 行同列（score）。
    tableRef.value!.setEditValue('score', 95);
    await nextTick();
    const input2 = host.querySelector<HTMLInputElement>('.s-table-cell-editor')!;
    input2.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    );
    await vi.waitFor(() => expect(tableRef.value!.getEditing()).toBeNull());
    await nextTick();
    const r1Score = host.querySelector<HTMLElement>(
      'td[data-row-index="1"][data-column-id="score"]'
    )!;
    expect(document.activeElement).toBe(r1Score);
    expect(tableRef.value!.getRowByKey(1)?.score).toBe(95);

    // 4. F2 在聚焦格进入编辑（保留原值 85）。
    r1Score.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true })
    );
    await nextTick();
    expect(tableRef.value!.getEditing()?.values.score).toBe(85);
    tableRef.value!.cancelEdit();
    await nextTick();

    // 5. 框选多格后按 Delete 单事务批量清空可编辑格。
    tableRef.value!.setCellRange({ startRow: 0, startCol: 1, endRow: 1, endCol: 1 });
    await nextTick();
    r0Name.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })
    );
    await vi.waitFor(() => {
      expect(tableRef.value!.getRowByKey(1)?.name).toBe('');
      expect(tableRef.value!.getRowByKey(2)?.name).toBe('');
    });
  });

  it('支持 Ctrl+V 粘贴 Excel TSV 矩阵与 1×1 单值平铺填充框选区域', async () => {
    const tableRef = ref<STableInstance<Employee>>();
    const dataUpdates: Employee[][] = [];
    const dataSource = shallowRef<Employee[]>([
      { id: 1, name: 'Ada', score: 90 },
      { id: 2, name: 'Grace', score: 85 },
    ]);
    const mounted = mountSTable<Employee>(() => ({
      columns: [
        { id: 'id', accessorKey: 'id', header: 'ID' },
        { id: 'name', accessorKey: 'name', header: 'Name', editable: true },
        { id: 'score', accessorKey: 'score', header: 'Score', editable: true, editor: 'number' },
      ],
      dataSource: dataSource.value,
      rowKey: 'id',
      cellRangeSelection: true,
      ref: tableRef,
      'onUpdate:dataSource': (next: Employee[]) => {
        dataUpdates.push(next);
        dataSource.value = next;
      },
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const root = host.querySelector<HTMLElement>('.s-table')!;
    // 1. 2×2 矩阵粘贴：只触发 1 次 update:dataSource，并自动解析数字列。
    tableRef.value!.setCellRange({ startRow: 0, startCol: 1, endRow: 0, endCol: 1 });
    await nextTick();
    root.dispatchEvent(createPasteEvent('Alice\t100\r\nBob\t200\r\n'));
    await vi.waitFor(() => expect(dataUpdates).toHaveLength(1));

    expect(dataSource.value).toEqual([
      { id: 1, name: 'Alice', score: 100 },
      { id: 2, name: 'Bob', score: 200 },
    ]);

    // 2. 1×1 单值粘贴到 2×1 选区：自动平铺填满选区内全部可编辑格。
    tableRef.value!.setCellRange({ startRow: 0, startCol: 1, endRow: 1, endCol: 1 });
    await nextTick();
    root.dispatchEvent(createPasteEvent('Unified'));
    await vi.waitFor(() => expect(dataUpdates).toHaveLength(2));

    expect(dataSource.value.map((row) => row.name)).toEqual(['Unified', 'Unified']);
  });

  it('点击/拖拽序号列选中整行，支持整行复制快速粘贴到另一行或多行平铺填充并还原负数', async () => {
    const tableRef = ref<STableInstance<Employee>>();
    const dataUpdates: Employee[][] = [];
    const dataSource = shallowRef<Employee[]>([
      { id: 1, name: 'Ada', score: -50 },
      { id: 2, name: 'Grace', score: 85 },
      { id: 3, name: 'Linus', score: 60 },
      { id: 4, name: 'Ken', score: 70 },
    ]);
    const mounted = mountSTable<Employee>(() => ({
      columns: [
        { id: 'id', accessorKey: 'id', header: 'ID' },
        { id: 'name', accessorKey: 'name', header: 'Name', editable: true },
        { id: 'score', accessorKey: 'score', header: 'Score', editable: true, editor: 'number' },
      ],
      dataSource: dataSource.value,
      rowKey: 'id',
      seq: true,
      cellRangeSelection: true,
      ref: tableRef,
      'onUpdate:dataSource': (next: Employee[]) => {
        dataUpdates.push(next);
        dataSource.value = next;
      },
    }));
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const seqCells = host.querySelectorAll<HTMLElement>(
      `tbody td[data-column-id="${SEQ_COLUMN_ID}"]`
    );

    // 1. 点击第 1 行序号格 → 选中第 1 行全部业务列（跳过序号列 0）
    seqCells[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(tableRef.value!.getCellRange()).toEqual({
      startRow: 0,
      endRow: 0,
      startCol: 1,
      endCol: 3,
    });

    // 复制第 1 行（含负数 -50，带防公式注入前缀）
    const copied = await tableRef.value!.copyCellRange({ writeToClipboard: false });
    expect(copied).toBe("1\tAda\t'-50");

    // 2. 点击第 2 行序号格，调用 pasteCellRange()（回退到最近一次复制）快速粘贴整行
    seqCells[1]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(await tableRef.value!.pasteCellRange()).toBe(1);
    await nextTick();

    expect(dataSource.value[1]).toEqual({ id: 2, name: 'Ada', score: -50 });
    expect(tableRef.value!.getCellRange()).toEqual({
      startRow: 1,
      endRow: 1,
      startCol: 1,
      endCol: 3,
    });

    // 3. 拖拽第 3–4 行序号格，单次 Ctrl+V 粘贴将第 1 行平铺写入两行，且保留各自只读 id
    seqCells[2]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    seqCells[3]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup'));
    await nextTick();
    expect(tableRef.value!.getCellRange()).toEqual({
      startRow: 2,
      endRow: 3,
      startCol: 1,
      endCol: 3,
    });

    const root = host.querySelector<HTMLElement>('.s-table')!;
    root.dispatchEvent(createPasteEvent(copied));
    await vi.waitFor(() => expect(dataUpdates).toHaveLength(2));

    expect(dataSource.value[2]).toEqual({ id: 3, name: 'Ada', score: -50 });
    expect(dataSource.value[3]).toEqual({ id: 4, name: 'Ada', score: -50 });
    expect(tableRef.value!.getCellRange()).toEqual({
      startRow: 2,
      endRow: 3,
      startCol: 1,
      endCol: 3,
    });
  });
});
