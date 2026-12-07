/** DOM 虚拟行池的单个复用槽位。 */
export interface PooledVirtualSlot<TItem, TKey = string> {
  /** 稳定的 v-for key，供渲染层就地复用同一 DOM 节点。 */
  slotKey: string;
  /** 当前槽位承载的业务渲染项。 */
  item: TItem;
  /** 当前承载项的稳定标识键。 */
  itemKey: TKey;
}

export interface VirtualRowPool<TItem, TKey = string> {
  /**
   * 按新一帧可见窗口更新槽位分配：
   * - 仍在窗口内的行锁定原槽位，避免 DOM 移动或卸载；
   * - 新进入窗口的行就地接管刚离屏的槽位，稳态滚动期间 0 DOM 创建/销毁；
   * - 窗口收缩或数据清空时裁掉多余槽位，避免残留隐藏行节点。
   */
  sync: (
    items: readonly TItem[],
    getKey: (item: TItem) => TKey
  ) => PooledVirtualSlot<TItem, TKey>[];
  /** 清空池状态（关闭虚拟化或卸载时调用）。 */
  reset: () => void;
}

/** 创建框架无关的虚拟行 DOM 槽位复用池。 */
export const createVirtualRowPool = <TItem, TKey = string>(
  prefix = 'pool'
): VirtualRowPool<TItem, TKey> => {
  let nextSlotId = 0;
  let slots: PooledVirtualSlot<TItem, TKey>[] = [];

  const sync = (
    items: readonly TItem[],
    getKey: (item: TItem) => TKey
  ): PooledVirtualSlot<TItem, TKey>[] => {
    const count = items.length;
    if (count === 0) {
      slots = [];
      return [];
    }

    const incomingByKey = new Map<TKey, TItem>();
    for (let i = 0; i < count; i++) {
      const item = items[i]!;
      incomingByKey.set(getKey(item), item);
    }

    // 第一趟：留屏项锁定原槽位，并收集已离屏的可复用槽位下标。
    const retainedKeys = new Set<TKey>();
    const freeIndices: number[] = [];
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!;
      const nextItem = incomingByKey.get(slot.itemKey);
      if (nextItem !== undefined) {
        slot.item = nextItem;
        retainedKeys.add(slot.itemKey);
      } else {
        freeIndices.push(i);
      }
    }

    // 第二趟：新进屏项优先复用已释放槽位，不足时再扩充新槽位。
    let freeCursor = 0;
    for (let i = 0; i < count; i++) {
      const item = items[i]!;
      const itemKey = getKey(item);
      if (retainedKeys.has(itemKey)) continue;
      if (freeCursor < freeIndices.length) {
        const target = slots[freeIndices[freeCursor++]!]!;
        target.item = item;
        target.itemKey = itemKey;
      } else {
        slots.push({
          slotKey: `${prefix}-${nextSlotId++}`,
          item,
          itemKey,
        });
      }
    }

    // 窗口收缩（如过滤后数据骤减）：移除未被重新认领的冗余槽位，保持 DOM 行数与窗口严格一致。
    if (freeCursor < freeIndices.length) {
      const unused = new Set<number>();
      for (let i = freeCursor; i < freeIndices.length; i++) {
        unused.add(freeIndices[i]!);
      }
      slots = slots.filter((_, index) => !unused.has(index));
    }

    // 返回浅拷贝数组触发渲染层更新，槽位对象本身保留稳定 slotKey。
    return slots.slice();
  };

  const reset = () => {
    slots = [];
  };

  return { sync, reset };
};
