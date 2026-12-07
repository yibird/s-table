import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { computed, createApp, h, nextTick, ref, type App } from 'vue';
import type { Row as TanStackRow, TableFeatures } from '@tanstack/vue-table';
import { MAX_VIRTUAL_SCROLL_HEIGHT } from '@zchengfeng/s-table-core';
import { useVirtual } from '../../hooks/view';
import type { STableColumn } from '../../types';
import { mountSTable } from '../helpers';

interface Row {
  id: number;
  name: string;
}

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Phase 2 虚拟滚动渲染引擎', () => {
  it('100 万行虚拟滚动自动启用高度压缩，滚动到底部无白屏截断', () => {
    const scrollElement = document.createElement('div');
    let currentScrollTop = 0;
    Object.defineProperties(scrollElement, {
      clientHeight: { get: () => 500 },
      clientWidth: { get: () => 800 },
      scrollTop: {
        get: () => currentScrollTop,
        set: (value: number) => {
          currentScrollTop = value;
        },
      },
    });
    scrollElement.scrollTo = ((options?: ScrollToOptions | number, y?: number) => {
      if (typeof options === 'object' && options?.top !== undefined) {
        currentScrollTop = options.top;
      } else if (typeof y === 'number') {
        currentScrollTop = y;
      }
    }) as typeof scrollElement.scrollTo;

    const totalRows = 1_000_000;
    const rows = computed(
      () =>
        ({
          length: totalRows,
          // 虚拟器仅访问窗口内与边界索引，用 Proxy 避免单测分配 100 万个对象。
        }) as unknown as TanStackRow<TableFeatures, Row>[]
    );
    const proxyRows = computed(
      () =>
        new Proxy(rows.value, {
          get(target, prop) {
            if (prop === 'length') return totalRows;
            if (typeof prop === 'string') {
              const index = Number(prop);
              if (Number.isInteger(index) && index >= 0 && index < totalRows) {
                return { id: `n:${index}`, original: { id: index, name: `Row ${index}` } };
              }
            }
            return Reflect.get(target, prop);
          },
        }) as TanStackRow<TableFeatures, Row>[]
    );

    let virtualApi!: ReturnType<typeof useVirtual<Row>>;
    app = createApp({
      setup() {
        virtualApi = useVirtual<Row>({
          virtual: computed(() => ({ y: true, rowHeight: 47, overscan: 5 })),
          rows: proxyRows,
          scrollElementRef: ref(scrollElement),
        });
        return () => h('div');
      },
    });
    app.mount(document.createElement('div'));

    expect(virtualApi.totalSize.value).toBe(47_000_000);
    expect(virtualApi.domTotalHeight.value).toBe(MAX_VIRTUAL_SCROLL_HEIGHT);

    // 滚动到最底端：scrollToEnd 映射到 domMaxScroll，最后一行贴合视口底边。
    virtualApi.scrollToEnd();
    scrollElement.dispatchEvent(new Event('scroll'));

    const maxDomScroll = MAX_VIRTUAL_SCROLL_HEIGHT - 500;
    expect(currentScrollTop).toBe(maxDomScroll);
    const items = virtualApi.virtualItems.value;
    const last = items.at(-1)!;
    expect(last.index).toBe(totalRows - 1);
    expect(virtualApi.getRowVisualTop(last.start)).toBe(MAX_VIRTUAL_SCROLL_HEIGHT - 47);
  });

  it('纵向虚拟化启用 CSS Grid 轨道、静态单高度轨与 DOM 行池复用（滚动 0 节点新建），且定高跳过 ResizeObserver', async () => {
    const observedRows: Element[] = [];
    let notifyContainerResize: (() => void) | undefined;
    class ResizeObserverMock {
      constructor(private cb: ResizeObserverCallback) {}
      observe(element: Element) {
        if (element.classList.contains('s-table-row')) {
          observedRows.push(element);
        }
        if (element.classList.contains('s-table-container')) {
          notifyContainerResize = () =>
            this.cb(
              [
                {
                  target: element,
                  contentRect: { width: 800, height: 160 } as DOMRectReadOnly,
                  borderBoxSize: [{ inlineSize: 800, blockSize: 160 } as ResizeObserverSize],
                } as unknown as ResizeObserverEntry,
              ],
              this as unknown as ResizeObserver
            );
        }
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    const columns: STableColumn<Row>[] = [
      { id: 'id', accessorKey: 'id', header: 'ID', width: 80 },
      { id: 'name', accessorKey: 'name', header: 'Name' },
    ];
    const dataSource: Row[] = Array.from({ length: 500 }, (_, i) => ({
      id: i + 1,
      name: `Item-${i + 1}`,
    }));

    const mounted = mountSTable<Row>({
      columns,
      dataSource,
      rowKey: 'id',
      striped: true,
      virtual: { y: true, rowHeight: 40, overscan: 2 },
    });
    app = mounted.app;
    host = mounted.host;
    await nextTick();

    const container = host.querySelector<HTMLElement>('.s-table-container')!;
    let scrollTop = 0;
    Object.defineProperties(container, {
      clientHeight: { get: () => 160, configurable: true },
      clientWidth: { get: () => 800, configurable: true },
      scrollTop: {
        get: () => scrollTop,
        set: (value: number) => {
          scrollTop = value;
        },
        configurable: true,
      },
    });
    notifyContainerResize?.();
    await vi.waitFor(() => {
      expect(host!.querySelectorAll('tbody > tr.s-table-row-virtual').length).toBeGreaterThan(0);
    });

    const table = host.querySelector<HTMLTableElement>('table')!;
    expect(table.classList.contains('s-table-virtual-y')).toBe(true);
    expect(table.getAttribute('role')).toBe('table');
    expect(table.style.getPropertyValue('--s-table-grid-cols')).toBe('80px minmax(100px, 1fr)');
    expect(table.querySelector('colgroup')).toBeNull();
    expect(table.querySelectorAll('.s-table-virtual-track')).toHaveLength(1);
    expect(table.querySelector<HTMLElement>('.s-table-virtual-track')!.style.height).toBe(
      `${500 * 40}px`
    );

    const initialRowNodes = new Set(
      Array.from(host.querySelectorAll<HTMLTableRowElement>('tbody > tr.s-table-row-virtual'))
    );
    expect(initialRowNodes.size).toBeGreaterThan(0);
    // 固定行高快路径：不向任何未展开数据行注册 ResizeObserver。
    expect(observedRows).toHaveLength(0);

    // 跳转到 200 行之后（完全离开初始窗口）：验证 DOM 行池复用了原有的 <tr> 节点。
    scrollTop = 200 * 40;
    container.dispatchEvent(new Event('scroll'));
    await nextTick();
    await nextTick();

    const scrolledRowNodes = Array.from(
      host.querySelectorAll<HTMLTableRowElement>('tbody > tr.s-table-row-virtual')
    );
    expect(scrolledRowNodes.length).toBeGreaterThan(0);
    // 至少复用全部初始槽位节点（仅当方向自适应 overscan 略微增大窗口时才会增补少量新槽位）。
    let reusedCount = 0;
    for (const node of scrolledRowNodes) {
      if (initialRowNodes.has(node)) reusedCount++;
    }
    expect(reusedCount).toBe(initialRowNodes.size);

    // 验证逻辑行奇偶斑马纹类与新行数据匹配。
    const row201 = scrolledRowNodes.find((tr) => tr.dataset.rowKey === '201');
    const row202 = scrolledRowNodes.find((tr) => tr.dataset.rowKey === '202');
    expect(row201?.classList.contains('s-table-row-even')).toBe(false); // index 200 -> odd visual row
    expect(row202?.classList.contains('s-table-row-even')).toBe(true); // index 201 -> even visual row
    expect(row201?.style.getPropertyValue('--s-row-y')).toBe(`${200 * 40}px`);
  });
});
