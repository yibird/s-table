import { expect, openFixture, test } from '../support/test';

test.beforeEach(async ({ page }) => {
  await openFixture(page, 'advanced');
});

test('双击编辑提交不可变数据并派发编辑事件', async ({ page }) => {
  const scope = page.getByTestId('editing-table');
  const nameCell = scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="name"]');

  await nameCell.dblclick();
  const editor = nameCell.locator('input.s-table-cell-editor');
  await expect(editor).toBeFocused();
  await editor.fill('Ada Lovelace');
  await editor.press('Enter');

  await expect(nameCell).toHaveText('Ada Lovelace');
  await expect(page.getByTestId('edit-event')).toHaveText('cell:1:Ada Lovelace:90');
});

test('单元格编辑态整格高亮铺满且进入退出零行高跳动', async ({ page }) => {
  const scope = page.getByTestId('editing-table');
  const row = scope.locator('.s-table-row[data-row-key="1"]');
  const nameCell = row.locator('td[data-column-id="name"]');
  const scoreCell = row.locator('td[data-column-id="score"]');

  const before = await nameCell.evaluate((cell) => {
    const style = getComputedStyle(cell);
    return {
      rowHeight: cell.parentElement!.getBoundingClientRect().height,
      cellBg: style.backgroundColor,
      paddingLeft: style.paddingLeft,
      transitionProperty: style.transitionProperty,
    };
  });

  expect(before.transitionProperty).toContain('padding');
  expect(before.transitionProperty).toContain('font-size');
  expect(before.transitionProperty).toContain('line-height');

  await nameCell.dblclick();
  const editor = nameCell.locator('input.s-table-cell-editor');
  await expect(editor).toBeFocused();

  const editing = await nameCell.evaluate((cell) => {
    const input = cell.querySelector<HTMLInputElement>('input.s-table-cell-editor')!;
    const cellStyle = getComputedStyle(cell);
    const afterStyle = getComputedStyle(cell, '::after');
    const inputStyle = getComputedStyle(input);
    return {
      rowHeight: cell.parentElement!.getBoundingClientRect().height,
      cellPaddingLeft: cellStyle.paddingLeft,
      cellBg: cellStyle.backgroundColor,
      afterBoxShadow: afterStyle.boxShadow,
      inputBorderWidth: inputStyle.borderTopWidth,
      inputBg: inputStyle.backgroundColor,
      inputPaddingLeft: inputStyle.paddingLeft,
      inputRect: input.getBoundingClientRect(),
      cellRect: cell.getBoundingClientRect(),
    };
  });

  expect(editing.cellPaddingLeft).toBe(before.paddingLeft);
  expect(Math.abs(editing.rowHeight - before.rowHeight)).toBeLessThanOrEqual(1);
  expect(editing.cellBg).not.toBe(before.cellBg);
  expect(editing.afterBoxShadow).toContain('0px 0px 0px 1px inset');
  expect(editing.inputBorderWidth).toBe('0px');
  expect(editing.inputBg).toBe('rgba(0, 0, 0, 0)');
  expect(editing.inputPaddingLeft).toBe(before.paddingLeft);
  expect(Math.abs(editing.inputRect.left - editing.cellRect.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(editing.inputRect.width - editing.cellRect.width)).toBeLessThanOrEqual(2);

  await editor.press('Escape');
  await scoreCell.dblclick();
  const scoreEditor = scoreCell.locator('input.s-table-cell-editor');
  await expect(scoreEditor).toBeFocused();
  const scoreRowHeight = await row.evaluate((el) => el.getBoundingClientRect().height);
  expect(Math.abs(scoreRowHeight - before.rowHeight)).toBeLessThanOrEqual(1);
});

test('树形数据展开并暴露 click/contextmenu/hover/keydown 事件', async ({ page }) => {
  const scope = page.getByTestId('tree-event-table');
  const childCell = scope.getByRole('cell', { name: 'Runtime', exact: true });

  await expect(scope.locator('.s-table-row')).toHaveCount(4);
  await childCell.hover();
  await expect(page.getByTestId('tree-event')).toHaveText('enter:11:name:1');
  await childCell.click();
  await expect(page.getByTestId('tree-event')).toHaveText('click:11:name:1');
  await childCell.click({ button: 'right' });
  await expect(page.getByTestId('tree-event')).toHaveText('context:11:name:1');
  await childCell.focus();
  await childCell.press('ArrowRight');
  await expect(page.getByTestId('tree-event')).toHaveText('key:11:ArrowRight');
});
