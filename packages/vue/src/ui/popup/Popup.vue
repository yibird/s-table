<template>
  <component :is="triggerTag" ref="referenceRef" :class="['s-popup-trigger', triggerClass]">
    <slot
      name="trigger"
      :open="isOpen"
      :toggle="handleToggle"
      :close="close"
      :placement="resolvedPlacement"
    />

    <Teleport v-if="teleportTarget" :to="teleportTarget">
      <Transition name="scale-down" @after-leave="handleAfterLeave">
        <div
          v-if="isOpen"
          :id="popupId"
          ref="floatingRef"
          :class="['s-popup-content', popupClass]"
          :style="floatingStyles"
          :data-placement="resolvedPlacement"
          :role="role"
          :aria-label="ariaLabel"
          @click="handleContentClick"
          @keydown="handleContentKeydown"
        >
          <slot
            :open="isOpen"
            :toggle="handleToggle"
            :close="close"
            :placement="resolvedPlacement"
          />
        </div>
      </Transition>
    </Teleport>
  </component>
</template>

<script setup lang="ts">
import { shallowRef, toRef } from 'vue';
import { POPUP_FOCUSABLE_SELECTOR, usePopup } from './usePopup';
import type { PopupProps, PopupSlotScope } from './types';
import './styles.less';

const props = withDefaults(defineProps<PopupProps>(), {
  open: undefined,
  placement: 'bottom-start',
  offset: 4,
  triggerTag: 'div',
  role: 'dialog',
  stopClick: false,
  closeOnEsc: true,
  menuNavigation: false,
  disabled: false,
});

const emit = defineEmits<{
  'update:open': [open: boolean];
  openChange: [open: boolean];
  beforeOpen: [];
}>();

defineSlots<{
  trigger?: (scope: PopupSlotScope) => unknown;
  default?: (scope: PopupSlotScope) => unknown;
}>();

const referenceRef = shallowRef<HTMLElement | null>(null);
const floatingRef = shallowRef<HTMLElement | null>(null);

const {
  isOpen,
  floatingStyles,
  placement: resolvedPlacement,
  teleportTarget,
  open,
  close,
  toggle,
  focusInitial,
  handleAfterLeave,
  handleMenuKeydown,
} = usePopup(referenceRef, floatingRef, {
  open: toRef(props, 'open'),
  placement: toRef(props, 'placement'),
  offsetPx: toRef(props, 'offset'),
  disabled: toRef(props, 'disabled'),
  menuItemSelector: toRef(props, 'menuItemSelector'),
  getContainer: (trigger) => props.getContainer?.(trigger) ?? null,
  getInitialFocus: (root) =>
    root.querySelector<HTMLElement>(props.initialFocusSelector ?? POPUP_FOCUSABLE_SELECTOR),
  onOpenChange: (next) => {
    emit('update:open', next);
    emit('openChange', next);
  },
});

const handleToggle = () => {
  toggle(() => emit('beforeOpen'));
};

const handleContentClick = (event: MouseEvent) => {
  if (props.stopClick) event.stopPropagation();
};

const handleContentKeydown = (event: KeyboardEvent) => {
  if (props.menuNavigation) {
    handleMenuKeydown(event);
    return;
  }
  if (props.closeOnEsc && event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }
};

defineExpose({
  isOpen,
  open: () => open(() => emit('beforeOpen')),
  close,
  toggle: handleToggle,
  focusInitial,
});
</script>
