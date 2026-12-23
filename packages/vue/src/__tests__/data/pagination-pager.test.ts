import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { nextTick, type App } from 'vue';
import { mountSTable } from '../helpers';
import type { STableColumn } from '../../types';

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

const mountWithPages = async (total: number, pagination: Record<string, unknown>) => {
  const mounted = mountSTable<Row>({
    columns,
    dataSource: Array.from({ length: total }).map((_, index) => ({
      id: index + 1,
      name: `n${index + 1}`,
    })),
    pagination: { pageSize: 10, ...pagination },
  } as never);
  app = mounted.app;
  host = mounted.host;
  await nextTick();
};

/** 分页器除「上一页 / 下一页」之外的全部槽位（页码 + 省略号）。 */
const pagerSlots = (): string[] =>
  Array.from(
    host!.querySelectorAll<HTMLElement>(
      '.s-pagination-item:not(.s-pagination-prev):not(.s-pagination-next)'
    )
  ).map((element) => {
    if (element.classList.contains('s-pagination-jump-prev')) return '…prev';
    if (element.classList.contains('s-pagination-jump-next')) return '…next';
    return element.textContent?.trim() ?? '';
  });

describe('分页页码窗口', () => {
  it('默认槽位上限为 7：长列表中间页展示首尾 + 相邻页 + 两侧省略号', async () => {
    await mountWithPages(200, { current: 10 });
    const slots = pagerSlots();
    expect(slots).toHaveLength(7);
    expect(slots).toEqual(['1', '…prev', '9', '10', '11', '…next', '20']);
  });

  it('showLessItems 把槽位上限压到 5，且仍保证首尾与当前页', async () => {
    await mountWithPages(200, { current: 10, showLessItems: true });
    const slots = pagerSlots();
    expect(slots).toHaveLength(5);
    expect(slots).toEqual(['1', '…prev', '10', '…next', '20']);
  });

  it('showLessItems 在首页附近不产生多余的省略号', async () => {
    await mountWithPages(200, { current: 1, showLessItems: true });
    expect(pagerSlots()).toEqual(['1', '2', '3', '…next', '20']);
  });

  it('showLessItems 在末页附近不产生多余的省略号', async () => {
    await mountWithPages(200, { current: 20, showLessItems: true });
    expect(pagerSlots()).toEqual(['1', '…prev', '18', '19', '20']);
  });

  it('页数不超过槽位上限时不省略，直接铺满', async () => {
    await mountWithPages(50, { current: 3 });
    expect(pagerSlots()).toEqual(['1', '2', '3', '4', '5']);

    await mountWithPages(50, { current: 2, showLessItems: true });
    expect(pagerSlots()).toEqual(['1', '2', '3', '4', '5']);
  });

  it('快速跳转拒绝非纯数字及 IME 组合回车', async () => {
    const onChange = vi.fn();
    await mountWithPages(100, { current: 1, showQuickJumper: true, onChange });
    const input = host!.querySelector<HTMLInputElement>('.s-pagination-quick-jumper-input')!;

    input.value = '2abc';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await nextTick();
    expect(onChange).not.toHaveBeenCalled();

    input.value = '3';
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })
    );
    await nextTick();
    expect(onChange).not.toHaveBeenCalled();

    input.value = ' 4 ';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await nextTick();
    expect(onChange).toHaveBeenCalledWith(4, 10);
  });
});
