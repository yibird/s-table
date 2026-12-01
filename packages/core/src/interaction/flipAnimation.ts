export interface FlipAnimationOptions {
  /** 动画容器 getter，例如 thead 或 tbody。 */
  getContainer: () => HTMLElement | null;
  selector: string;
  axis: 'x' | 'y';
  getKey: (element: HTMLElement, index: number) => string | undefined;
  duration?: number;
  easing?: string;
  maxElements?: number;
}

export interface FlipAnimation {
  capturePositions(): Map<string, number>;
  animate(oldPositions: Map<string, number>): void;
  cancel(): void;
}

/** 框架无关的 DOM FLIP 动画实现；生命周期清理由调用方负责。 */
export const createFlipAnimation = ({
  getContainer,
  selector,
  axis,
  getKey,
  duration = 200,
  easing = 'ease',
  maxElements = 100,
}: FlipAnimationOptions): FlipAnimation => {
  let cleanup: (() => void) | undefined;

  const capturePositions = (): Map<string, number> => {
    const container = getContainer();
    const map = new Map<string, number>();
    if (!container) return map;
    const elements = container.querySelectorAll<HTMLElement>(selector);
    if (elements.length > maxElements) return map;
    elements.forEach((element, index) => {
      const key = getKey(element, index);
      if (key === undefined) return;
      const rect = element.getBoundingClientRect();
      map.set(key, axis === 'x' ? rect.left : rect.top);
    });
    return map;
  };

  const animate = (oldPositions: Map<string, number>) => {
    cleanup?.();
    cleanup = undefined;

    const container = getContainer();
    if (!container) return;
    const elements = container.querySelectorAll<HTMLElement>(selector);
    if (elements.length > maxElements) return;
    const moved: Array<{ element: HTMLElement; delta: number }> = [];

    // 先批量读布局，再批量写样式，避免循环中交错读写触发多次同步回流。
    elements.forEach((element, index) => {
      const key = getKey(element, index);
      if (key === undefined) return;
      const oldPosition = oldPositions.get(key);
      if (oldPosition === undefined) return;
      const rect = element.getBoundingClientRect();
      const newPosition = axis === 'x' ? rect.left : rect.top;
      const delta = oldPosition - newPosition;
      if (Math.abs(delta) >= 1) moved.push({ element, delta });
    });

    if (moved.length === 0) return;
    const transform = axis === 'x' ? 'translateX' : 'translateY';
    const useWebAnimations =
      typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

    let cleaned = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const animations: Animation[] = [];
    const touchedElements = moved.map(({ element }) => element);
    for (const element of touchedElements) element.style.willChange = 'transform';

    const doCleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (timer !== undefined) clearTimeout(timer);
      for (const animation of animations) animation.cancel();
      for (const element of touchedElements) {
        element.style.transition = '';
        element.style.transform = '';
        element.style.willChange = '';
      }
      if (cleanup === doCleanup) cleanup = undefined;
    };

    if (useWebAnimations) {
      // WAAPI 在合成线程播放 transform，不触发逐帧布局/样式重算；
      // 仅保留一个兜底计时器，防止页面隐藏时 finished 不回调导致 will-change 常驻。
      for (const { element, delta } of moved) {
        animations.push(
          element.animate(
            [
              { transform: `${transform}(${delta}px)` },
              { transform: `${transform}(0px)` },
            ],
            { duration, easing, fill: 'none' }
          )
        );
      }
      timer = setTimeout(doCleanup, duration + 50);
      cleanup = doCleanup;
      void Promise.allSettled(animations.map((animation) => animation.finished)).then(doCleanup);
      return;
    }

    // 旧浏览器回退：先提交 Invert 状态，再切到 Play 状态。
    for (const { element, delta } of moved) {
      element.style.transition = 'none';
      element.style.transform = `${transform}(${delta}px)`;
    }
    container.getBoundingClientRect();
    for (const { element } of moved) {
      element.style.transition = `transform ${duration}ms ${easing}`;
      element.style.transform = '';
    }

    const firstElement = touchedElements[0]!;
    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.propertyName === 'transform') doCleanup();
    };
    firstElement.addEventListener('transitionend', handleTransitionEnd);
    firstElement.addEventListener('transitioncancel', doCleanup);
    timer = setTimeout(doCleanup, duration + 50);
    const previousCleanup = doCleanup;
    cleanup = () => {
      firstElement.removeEventListener('transitionend', handleTransitionEnd);
      firstElement.removeEventListener('transitioncancel', doCleanup);
      previousCleanup();
    };
  };

  const cancel = () => cleanup?.();
  return { capturePositions, animate, cancel };
};
