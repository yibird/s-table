import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  provide,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from 'vue';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type Middleware,
  type Placement,
  type ReferenceElement,
} from '@floating-ui/vue';
import { useThemeVariables } from '../../theme/useThemeVariables';
import { getOwnerDocument } from '../../utils';

export const POPUP_FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 统一菜单键盘导航（Escape 关闭与 ArrowUp/Down/Home/End 焦点循环）。 */
export const navigateMenu = (
  event: KeyboardEvent,
  root: HTMLElement | null,
  selector: string,
  onEscape: () => void,
  excludeRoot = false
) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    onEscape();
    return;
  }
  if (!root || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !excludeRoot || el !== root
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

type ElementRef = Readonly<ShallowRef<HTMLElement | null>>;
type OverlayChecker = (target: Node) => boolean;
const PopupOverlayRegistryKey: InjectionKey<(check: OverlayChecker) => () => void> =
  Symbol('STablePopupOverlay');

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
  /** 追加的 floating-ui 中间件（如 size）。 */
  extraMiddleware?: Middleware[];
  /** 外部点击监听事件类型。 */
  outsideEvent?: 'mousedown' | 'click';
  /** 是否监听外部点击关闭（Tooltip 等非交互浮层设为 false）。 */
  outsideClose?: boolean;
}

/** 统一 Floating UI 定位配置，复用 fixed/top-left 与默认避障中间件。 */
export const useOverlayPosition = (
  reference: Readonly<Ref<ReferenceElement | null>>,
  floating: Readonly<Ref<HTMLElement | null>>,
  options: {
    open: Readonly<Ref<boolean>>;
    placement?: Readonly<Ref<Placement>>;
    offsetPx?: number | Readonly<Ref<number | undefined>>;
    extraMiddleware?: Middleware[];
  }
) => {
  const middleware = computed(() => [
    offset(
      typeof options.offsetPx === 'number' ? options.offsetPx : (options.offsetPx?.value ?? 4)
    ),
    flip(),
    shift({ padding: 8 }),
    ...(options.extraMiddleware ?? []),
  ]);
  return useFloating(reference, floating, {
    open: options.open,
    placement: options.placement ?? 'bottom-start',
    strategy: 'fixed',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware,
  });
};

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
  const { floatingStyles: positionStyles, placement } = useOverlayPosition(
    referenceRef,
    floatingRef,
    {
      open: isOpen,
      placement: resolvedPlacement,
      offsetPx: options.offsetPx,
      extraMiddleware: options.extraMiddleware,
    }
  );

  const { themeVariables } = useThemeVariables(referenceRef, isOpen);
  const floatingStyles = computed(() => ({
    ...positionStyles.value,
    ...themeVariables.value,
  }));

  // ── 嵌套浮层注册（避免点击 Teleport 子浮层如 Select 下拉时误关父级 Popup）──
  const parentRegister = inject(PopupOverlayRegistryKey, undefined);
  const childOverlays = new Set<OverlayChecker>();
  provide(PopupOverlayRegistryKey, (check) => {
    childOverlays.add(check);
    const unregisterParent = parentRegister?.(check);
    return () => {
      childOverlays.delete(check);
      unregisterParent?.();
    };
  });
  const unregisterSelf = parentRegister?.((t) => Boolean(floatingRef.value?.contains(t)));

  // ── 外部点击关闭（仅打开时监听，零常驻全局监听器）──
  const outsideEvent = options.outsideEvent ?? 'mousedown';
  let listenerDocument: Document | undefined;
  const handleClickOutside = (event: MouseEvent) => {
    const target = event.target as Node | null;
    if (target) {
      if (referenceRef.value?.contains(target) || floatingRef.value?.contains(target)) return;
      for (const check of childOverlays) {
        if (check(target)) return;
      }
    }
    isOpen.value = false;
  };
  const removeOutsideListener = () => {
    listenerDocument?.removeEventListener(outsideEvent, handleClickOutside, true);
    listenerDocument = undefined;
  };

  watch(
    [isOpen, referenceRef],
    ([open, reference]) => {
      const ownerDocument =
        options.outsideClose !== false && open && reference
          ? getOwnerDocument(reference)
          : undefined;
      if (ownerDocument === listenerDocument) return;
      removeOutsideListener();
      if (!ownerDocument) return;
      listenerDocument = ownerDocument;
      listenerDocument.addEventListener(outsideEvent, handleClickOutside, true);
    },
    { immediate: true }
  );
  onBeforeUnmount(() => {
    removeOutsideListener();
    unregisterSelf?.();
  });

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

  const handleMenuKeydown = (event: KeyboardEvent) =>
    navigateMenu(
      event,
      floatingRef.value,
      options.menuItemSelector?.value ?? POPUP_FOCUSABLE_SELECTOR,
      () => close(true)
    );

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
