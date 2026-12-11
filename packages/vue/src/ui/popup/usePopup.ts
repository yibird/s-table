import {
  computed,
  nextTick,
  onBeforeUnmount,
  shallowRef,
  watch,
  type Ref,
  type ShallowRef,
} from 'vue';
import { autoUpdate, flip, offset, shift, useFloating, type Placement } from '@floating-ui/vue';
import { useThemeVariables } from '../../theme/useThemeVariables';
import { getOwnerDocument } from '../../utils';

export const POPUP_FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ElementRef = Readonly<ShallowRef<HTMLElement | null>>;

export interface UsePopupOptions {
  /** 归还焦点目标；未提供时自动查找 referenceRef 内首个可聚焦控件。 */
  focusTriggerRef?: ElementRef;
  /** 受控打开状态；提供且值非 undefined 时由外部持有状态。 */
  open?: Readonly<Ref<boolean | undefined>>;
  /** 打开状态变更通知。 */
  onOpenChange?: (open: boolean) => void;
  /** 弹层首选方位。 */
  placement?: Readonly<Ref<Placement | undefined>>;
  /** 弹层与触发器间距（px）。 */
  offsetPx?: Readonly<Ref<number | undefined>>;
  /** 浮层挂载容器解析器。 */
  getContainer?: (trigger: HTMLElement) => HTMLElement | null;
  /** 打开后首个焦点解析器。 */
  getInitialFocus?: (root: HTMLElement) => HTMLElement | null;
  /** 菜单方向键导航条目选择器。 */
  menuItemSelector?: Readonly<Ref<string | undefined>>;
  /** 是否禁用弹层。 */
  disabled?: Readonly<Ref<boolean | undefined>>;
}

/**
 * 通用浮层弹窗逻辑：
 * 统一承载 FloatingUI 定位、主题变量继承、Teleport 目标解析、外部点击关闭、
 * 打开聚焦 / 关闭退场后归还焦点与菜单键盘导航。
 */
export const usePopup = (
  referenceRef: ElementRef,
  floatingRef: ElementRef,
  options: UsePopupOptions = {}
) => {
  const internalOpen = shallowRef(false);
  const isOpen = computed<boolean>({
    get: () => options.open?.value ?? internalOpen.value,
    set: (value) => {
      if (value && options.disabled?.value) return;
      if (options.open && options.open.value !== undefined) {
        options.onOpenChange?.(value);
        return;
      }
      if (internalOpen.value === value) return;
      internalOpen.value = value;
      options.onOpenChange?.(value);
    },
  });

  const teleportTarget = computed<HTMLElement | null>(() => {
    const reference = referenceRef.value;
    if (!reference) return null;
    const container = options.getContainer?.(reference);
    return container?.isConnected ? container : reference.ownerDocument.body;
  });

  const resolvedPlacement = computed<Placement>(() => options.placement?.value ?? 'bottom-start');
  const middleware = computed(() => [
    offset(options.offsetPx?.value ?? 4),
    flip(),
    shift({ padding: 8 }),
  ]);

  const { floatingStyles: positionStyles, placement } = useFloating(referenceRef, floatingRef, {
    open: isOpen,
    placement: resolvedPlacement,
    strategy: 'fixed',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware,
  });

  const { themeVariables } = useThemeVariables(referenceRef, isOpen);
  const floatingStyles = computed(() => ({
    ...positionStyles.value,
    ...themeVariables.value,
  }));

  // ── 外部点击关闭（仅打开时监听，零常驻全局监听器）──
  let listenerDocument: Document | undefined;
  const handleClickOutside = (event: MouseEvent) => {
    const target = event.target as Node | null;
    if (target && (referenceRef.value?.contains(target) || floatingRef.value?.contains(target))) {
      return;
    }
    isOpen.value = false;
  };
  const removeOutsideListener = () => {
    listenerDocument?.removeEventListener('mousedown', handleClickOutside, true);
    listenerDocument = undefined;
  };

  watch(
    [isOpen, referenceRef],
    ([open, reference]) => {
      const ownerDocument = open && reference ? getOwnerDocument(reference) : undefined;
      if (ownerDocument === listenerDocument) return;
      removeOutsideListener();
      if (!ownerDocument) return;
      listenerDocument = ownerDocument;
      listenerDocument.addEventListener('mousedown', handleClickOutside, true);
    },
    { immediate: true }
  );
  onBeforeUnmount(removeOutsideListener);

  // ── 焦点管理 ──
  let restoreAfterLeave = false;

  const resolveFocusTrigger = (): HTMLElement | null => {
    if (options.focusTriggerRef?.value) return options.focusTriggerRef.value;
    const refEl = referenceRef.value;
    if (!refEl) return null;
    return refEl.querySelector<HTMLElement>(POPUP_FOCUSABLE_SELECTOR) ?? refEl;
  };

  const focusInitial = () => {
    nextTick(() => {
      if (!isOpen.value || !floatingRef.value) return;
      const target = options.getInitialFocus
        ? options.getInitialFocus(floatingRef.value)
        : floatingRef.value.querySelector<HTMLElement>(POPUP_FOCUSABLE_SELECTOR);
      target?.focus();
    });
  };

  const open = (onBeforeOpen?: () => void) => {
    if (options.disabled?.value) return;
    restoreAfterLeave = false;
    onBeforeOpen?.();
    isOpen.value = true;
    if (isOpen.value) focusInitial();
  };

  const close = (restoreFocus = false) => {
    restoreAfterLeave = restoreFocus;
    isOpen.value = false;
  };

  const toggle = (onBeforeOpen?: () => void) => {
    if (isOpen.value) {
      close(false);
    } else {
      open(onBeforeOpen);
    }
  };

  const handleAfterLeave = () => {
    if (!restoreAfterLeave) return;
    restoreAfterLeave = false;
    // 归还焦点不应顺带滚动页面：用户在浮层打开期间可能已经滚到别处，
    // 默认的 focus() 会把视口拉回触发器，造成「关闭下拉后页面突然跳走」。
    resolveFocusTrigger()?.focus({ preventScroll: true });
  };

  const handleMenuKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const root = floatingRef.value;
    if (!root) return;
    const items = Array.from(
      root.querySelectorAll<HTMLElement>(
        options.menuItemSelector?.value ?? POPUP_FOCUSABLE_SELECTOR
      )
    );
    if (items.length === 0) return;
    event.preventDefault();
    const currentIndex = items.indexOf((root.ownerDocument.activeElement as HTMLElement) ?? null);
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : event.key === 'ArrowDown'
            ? (currentIndex + 1) % items.length
            : (currentIndex - 1 + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  return {
    isOpen,
    floatingStyles,
    placement,
    teleportTarget,
    open,
    close,
    toggle,
    focusInitial,
    handleAfterLeave,
    handleMenuKeydown,
  };
};
