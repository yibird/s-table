<template>
  <Teleport v-if="teleportTarget" :to="teleportTarget">
    <div
      v-if="isOpen"
      ref="floatingRef"
      class="s-table-context-menu"
      :style="[floatingStyles, themeStyle]"
      role="menu"
      tabindex="-1"
      :aria-label="ariaLabel"
      @keydown="handleKeydown"
    >
      <Transition name="scale-down" appear>
        <div class="s-table-context-menu-inner">
          <slot />
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import type { STableThemeVariables } from '../../theme/useThemeVariables';
import { navigateMenu, useOverlayPosition } from '../../ui/popup/usePopup';

const props = withDefaults(
  defineProps<{
    isOpen?: boolean;
    posX?: number;
    posY?: number;
    close?: () => void;
    ariaLabel?: string;
    themeStyle?: STableThemeVariables;
    /** 触发节点（表格根节点），用于解析浮层容器。 */
    triggerNode?: HTMLElement | null;
    /** 浮层容器解析器；无效节点回退 body。 */
    getPopupContainer?: (triggerNode: HTMLElement) => HTMLElement | null;
  }>(),
  {
    isOpen: false,
    posX: 0,
    posY: 0,
    close: () => {},
    ariaLabel: 'Row actions',
    themeStyle: () => ({}),
    triggerNode: null,
    getPopupContainer: undefined,
  }
);

defineSlots<{
  default?: () => unknown;
}>();

const teleportTarget = computed<HTMLElement | null>(() => {
  const trigger = props.triggerNode;
  if (!trigger) return null;
  const resolved = props.getPopupContainer?.(trigger);
  return resolved?.isConnected ? resolved : trigger.ownerDocument.body;
});

const floatingRef = useTemplateRef<HTMLElement>('floatingRef');

// 构造 virtual element，供 floating-ui 计算定位
const virtualElement = computed(() => ({
  getBoundingClientRect() {
    return {
      x: props.posX,
      y: props.posY,
      top: props.posY,
      left: props.posX,
      bottom: props.posY,
      right: props.posX,
      width: 0,
      height: 0,
    };
  },
}));

const { floatingStyles } = useOverlayPosition(virtualElement, floatingRef, {
  open: computed(() => props.isOpen),
  placement: computed(() => 'right-start' as const),
});

const MENU_ITEM_SELECTOR =
  '[role^="menuitem"]:not([aria-disabled="true"]), button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

const getMenuItems = () =>
  Array.from(floatingRef.value?.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR) ?? []).filter(
    (element) => element !== floatingRef.value
  );

const handleKeydown = (event: KeyboardEvent) =>
  navigateMenu(event, floatingRef.value, MENU_ITEM_SELECTOR, () => props.close(), true);

watch(
  () => props.isOpen,
  (open) => {
    if (!open) return;
    nextTick(() => {
      // The menu may be closed again before Teleport finishes mounting. Avoid
      // restoring focus into a stale or hidden overlay in that case.
      if (!props.isOpen) return;
      (getMenuItems()[0] ?? floatingRef.value)?.focus();
    });
  }
);
</script>
