<template>
  <Teleport v-if="teleportTarget" :to="teleportTarget">
    <div
      v-if="visible"
      ref="floatingRef"
      class="s-table-cell-range-popover"
      :style="[floatingStyles, themeStyle]"
      role="region"
      :aria-label="ariaLabel"
    >
      <Transition name="scale-down" appear>
        <div class="s-table-cell-range-popover-inner">
          <slot />
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';
import { useFloating, offset as floatingOffset, flip, shift, autoUpdate } from '@floating-ui/vue';
import type { STableThemeVariables } from '../../theme/useThemeVariables';
import type { STableCellRangePopoverPlacement } from '../../types';

const props = withDefaults(
  defineProps<{
    isOpen?: boolean;
    /** 选区变更指纹，用于选区更新后在 DOM 重绘完成时立即重新测量定位。 */
    rangeKey?: string;
    /** 查询选中单元格与裁切可视范围的滚动容器（回退至 triggerNode）。 */
    anchorContainer?: HTMLElement | null;
    placement?: STableCellRangePopoverPlacement;
    offset?: number;
    ariaLabel?: string;
    themeStyle?: STableThemeVariables;
    triggerNode?: HTMLElement | null;
    getPopupContainer?: (triggerNode: HTMLElement) => HTMLElement | null;
  }>(),
  {
    isOpen: false,
    rangeKey: '',
    anchorContainer: null,
    placement: 'bottom-end',
    offset: 8,
    ariaLabel: 'Cell range popover',
    themeStyle: () => ({}),
    triggerNode: null,
    getPopupContainer: undefined,
  }
);

defineSlots<{
  default?: () => unknown;
}>();

const EMPTY_RECT = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };

const teleportTarget = computed<HTMLElement | null>(() => {
  const trigger = props.triggerNode;
  if (!trigger) return null;
  const resolved = props.getPopupContainer?.(trigger);
  return resolved?.isConnected ? resolved : trigger.ownerDocument.body;
});

const floatingRef = useTemplateRef<HTMLElement>('floatingRef');
const outOfView = shallowRef(false);
const visible = computed(() => props.isOpen && !outOfView.value);

/** 计算当前可见框选单元格的联合边界，并收敛到表格滚动视口内。 */
const measureSelectionRect = (): { rect: typeof EMPTY_RECT; hidden: boolean } => {
  const container = props.anchorContainer ?? props.triggerNode;
  if (!container) return { rect: EMPTY_RECT, hidden: true };
  const cells = container.querySelectorAll<HTMLElement>('tbody td.s-table-cell-range-selected');
  if (cells.length === 0) return { rect: EMPTY_RECT, hidden: true };

  let minLeft = Number.POSITIVE_INFINITY;
  let minTop = Number.POSITIVE_INFINITY;
  let maxRight = Number.NEGATIVE_INFINITY;
  let maxBottom = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < cells.length; i++) {
    const r = cells[i]!.getBoundingClientRect();
    if (r.left < minLeft) minLeft = r.left;
    if (r.top < minTop) minTop = r.top;
    if (r.right > maxRight) maxRight = r.right;
    if (r.bottom > maxBottom) maxBottom = r.bottom;
  }

  const containerRect = container.getBoundingClientRect();
  if (containerRect.width > 0 && containerRect.height > 0) {
    const stickyHeader = container.querySelector<HTMLElement>('thead.s-table-header-fixed');
    const headerBottom = stickyHeader ? stickyHeader.getBoundingClientRect().bottom : 0;
    const left = Math.max(minLeft, containerRect.left);
    const right = Math.min(maxRight, containerRect.right);
    const top = Math.max(minTop, containerRect.top, headerBottom);
    const bottom = Math.min(maxBottom, containerRect.bottom);
    if (right <= left || bottom <= top) {
      return { rect: EMPTY_RECT, hidden: true };
    }
    return {
      rect: {
        x: left,
        y: top,
        left,
        top,
        right,
        bottom,
        width: right - left,
        height: bottom - top,
      },
      hidden: false,
    };
  }

  return {
    rect: {
      x: minLeft,
      y: minTop,
      left: minLeft,
      top: minTop,
      right: maxRight,
      bottom: maxBottom,
      width: Math.max(0, maxRight - minLeft),
      height: Math.max(0, maxBottom - minTop),
    },
    hidden: false,
  };
};

const virtualElement = computed(() => ({
  getBoundingClientRect() {
    return measureSelectionRect().rect;
  },
}));

const middleware = computed(() => [floatingOffset(props.offset), flip(), shift({ padding: 8 })]);

const { floatingStyles, update } = useFloating(virtualElement, floatingRef, {
  open: visible,
  placement: computed(() => props.placement),
  strategy: 'fixed',
  transform: false,
  whileElementsMounted: autoUpdate,
  middleware,
});

const syncViewportVisibility = () => {
  if (!props.isOpen) {
    outOfView.value = false;
    return;
  }
  outOfView.value = measureSelectionRect().hidden;
};

watch(
  [() => props.isOpen, () => props.rangeKey, () => props.placement, () => props.offset],
  () => {
    if (!props.isOpen) {
      outOfView.value = false;
      return;
    }
    nextTick(() => {
      syncViewportVisibility();
      if (visible.value) update();
    });
  },
  { immediate: true }
);

let scrollTarget: HTMLElement | null = null;
const detachScroll = () => {
  scrollTarget?.removeEventListener('scroll', syncViewportVisibility);
  scrollTarget = null;
};

watch(
  [() => props.isOpen, () => props.anchorContainer],
  ([open, container]) => {
    detachScroll();
    if (!open || !container) return;
    scrollTarget = container;
    container.addEventListener('scroll', syncViewportVisibility, { passive: true });
  },
  { immediate: true }
);

onBeforeUnmount(detachScroll);
</script>
