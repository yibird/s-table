import type { Locator } from '@playwright/test';

export const renderedRows = (scope: Locator): Locator => scope.locator('tbody .s-table-row');

export const publicRowKeys = async (scope: Locator): Promise<string[]> =>
  renderedRows(scope).evaluateAll((rows) =>
    rows.map((row) => (row as HTMLElement).dataset.rowKey ?? '')
  );

export const columnTexts = async (row: Locator): Promise<string[]> =>
  row.locator('td').evaluateAll((cells) => cells.map((cell) => cell.textContent?.trim() ?? ''));

/**
 * 把 `color-mix()` 派生色规范化为 `rgb()` / `rgba()` 字符串。
 *
 * Chromium 对 `color-mix(in srgb, …)` 的计算值序列化为 `color(srgb 0.34 0.57 0.9)`，
 * 而普通 token 仍是 `rgb(…)`。同一份断言里混用两种格式会让颜色比较既脆弱又难读，
 * 因此统一换算到 0–255 的 rgb 语法后再比较。
 */
export const normalizeColor = (value: string): string => {
  const srgb = value.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/);
  if (!srgb) return value;
  const channels = [srgb[1]!, srgb[2]!, srgb[3]!].map((channel) =>
    Math.round(Number(channel) * 255)
  );
  const alpha = srgb[4] === undefined ? 1 : Number(srgb[4]);
  return alpha >= 1 ? `rgb(${channels.join(', ')})` : `rgba(${channels.join(', ')}, ${alpha})`;
};
