import type { Placement } from '@floating-ui/vue';

export interface PopupProps {
  /** 受控打开状态；undefined 时由组件内部维护开关。 */
  open?: boolean;
  /** 弹层首选方位（默认 'bottom-start'）。 */
  placement?: Placement;
  /** 弹层与触发器之间的间距（px，默认 4）。 */
  offset?: number;
  /** 自定义浮层挂载容器解析器；返回 null 或未挂载节点时回退到 body。 */
  getContainer?: (trigger: HTMLElement) => HTMLElement | null;
  /** 触发容器根标签（默认 'div'）。 */
  triggerTag?: 'div' | 'span';
  /** 触发容器附加类名。 */
  triggerClass?: string;
  /** 浮层内容附加类名。 */
  popupClass?: string;
  /** 浮层内容 DOM id（配合触发器 aria-controls）。 */
  popupId?: string;
  /** 无障碍角色（默认 'dialog'）。 */
  role?: 'dialog' | 'menu' | 'listbox';
  /** 浮层 aria-label。 */
  ariaLabel?: string;
  /** 点击浮层内部是否阻止冒泡（防止误触父级排序 / 拖拽）。 */
  stopClick?: boolean;
  /** 按 Escape 关闭并归还焦点（默认 true）。 */
  closeOnEsc?: boolean;
  /** 启用菜单键盘方向键导航（ArrowUp / ArrowDown / Home / End）。 */
  menuNavigation?: boolean;
  /** 菜单导航条目选择器（缺省取默认可聚焦元素）。 */
  menuItemSelector?: string;
  /** 打开后自动聚焦的目标选择器（缺省取首个可聚焦元素）。 */
  initialFocusSelector?: string;
  /** 禁用弹层触发。 */
  disabled?: boolean;
}

export interface PopupSlotScope {
  /** 当前弹层是否处于打开状态。 */
  open: boolean;
  /** 切换打开 / 关闭。 */
  toggle: () => void;
  /** 关闭弹层；restoreFocus 为 true 时退场后归还焦点给触发器。 */
  close: (restoreFocus?: boolean) => void;
  /** FloatingUI 计算后的实际展示方位。 */
  placement: Placement;
}
