import type { STableDragAnimation } from '../types';

/** 已归一化的拖拽动画配置；false 表示不播放动画。 */
export type ResolvedDragAnimation = false | { duration: number; easing: string };

const DEFAULT_DRAG_DURATION = 200;
const DEFAULT_DRAG_EASING = 'ease';
const MAX_DRAG_DURATION = 1000;

/**
 * 归一化行 / 列拖拽动画配置，约束异常时长与空缓动，避免配置错误导致长时间掉帧。
 */
export const resolveDragAnimation = (
  animation: boolean | STableDragAnimation | undefined
): ResolvedDragAnimation => {
  if (animation === undefined || animation === false) return false;
  if (animation === true) {
    return { duration: DEFAULT_DRAG_DURATION, easing: DEFAULT_DRAG_EASING };
  }
  const duration = Number.isFinite(animation.duration)
    ? Math.min(MAX_DRAG_DURATION, Math.max(0, Math.round(animation.duration!)))
    : DEFAULT_DRAG_DURATION;
  if (duration === 0) return false;
  return {
    duration,
    easing: animation.easing?.trim() || DEFAULT_DRAG_EASING,
  };
};
