import { expect, openFixture, test } from '../support/test';
import { columnTexts, publicRowKeys, renderedRows } from '../support/table';

test.beforeEach(async ({ page }) => {
  await openFixture(page, 'interaction');
});

test.describe('选择与展开', () => {
  test('受控多选、禁用行和公开选择 API 保持同步', async ({ page }) => {
    const scope = page.getByTestId('selection-expand-table');
    const row1 = scope.locator('.s-table-row[data-row-key="1"]');
    const row2 = scope.locator('.s-table-row[data-row-key="2"]');
    const row3 = scope.locator('.s-table-row[data-row-key="3"]');

    await expect(scope.locator('colgroup col[style*="width: 62px"]')).toHaveCount(1);
    await expect(page.getByTestId('selected-keys')).toHaveText('2');
    await expect(row2).toHaveClass(/s-table-row-selected/);
    await row1.locator('.s-checkbox-wrapper').click();
    await expect(page.getByTestId('selected-keys')).toHaveText('1,2');
    await expect(row1).toHaveClass(/s-table-row-selected/);
    await expect(row3.locator('input[type="checkbox"]')).toBeDisabled();

    await scope.locator('thead .s-checkbox-wrapper').click();
    await expect(page.getByTestId('selected-keys')).toHaveText('1,2,4,5');

    await page.getByTestId('api-clear-selection').click();
    await expect(page.getByTestId('selected-keys')).toBeEmpty();
    await page.getByTestId('api-select-all').click();
    await expect(page.getByTestId('selected-keys')).toHaveText('1,2,4,5');
  });

  test('暗黑模式覆盖选择菜单、Checkbox 与右键菜单', async ({ page }) => {
    await page.locator('html').evaluate((element) => element.classList.add('dark'));
    const selectionTable = page.getByTestId('selection-expand-table');
    const checkbox = selectionTable.locator('.s-table-row[data-row-key="1"] .s-checkbox-inner');

    await expect
      .poll(() =>
        checkbox.evaluate((element) => {
          const style = getComputedStyle(element);
          return { background: style.backgroundColor, border: style.borderColor };
        })
      )
      .toEqual({ background: 'rgb(20, 20, 20)', border: 'rgb(66, 66, 66)' });

    await selectionTable.locator('.s-table-selection-dropdown-trigger').click();
    const selectionMenu = page.locator('.s-table-selection-dropdown-menu');
    const selectionStyles = await selectionMenu.evaluate((element) => {
      const item = element.querySelector('.s-table-selection-dropdown-item');
      const divider = element.querySelector('.s-table-selection-dropdown-divider');
      if (!item || !divider) throw new Error('选择菜单结构不完整');
      return {
        background: getComputedStyle(element).backgroundColor,
        color: getComputedStyle(item).color,
        divider: getComputedStyle(divider).backgroundColor,
      };
    });
    expect(selectionStyles).toEqual({
      background: 'rgb(31, 31, 31)',
      color: 'rgba(255, 255, 255, 0.85)',
      divider: 'rgb(48, 48, 48)',
    });
    await page.keyboard.press('Escape');

    const contextTable = page.getByTestId('range-context-table');
    const contextRow = contextTable.locator('.s-table-row[data-row-key="3"]');
    // 并行跑多个 spec 时首次渲染更慢，先等行可交互再右键，避免右键落在空表体上。
    await expect(contextRow).toBeVisible();
    await contextRow.click({ button: 'right' });
    const contextMenu = page.locator('.s-table-context-menu-inner');
    await expect(contextMenu).toBeVisible();
    const contextStyles = await contextMenu.evaluate((element) => {
      const item = element.querySelector('.s-table-context-menu-item');
      if (!item) throw new Error('右键菜单项不存在');
      return {
        background: getComputedStyle(element).backgroundColor,
        inheritedColor: getComputedStyle(element).color,
        itemColor: getComputedStyle(item).color,
      };
    });
    expect(contextStyles).toEqual({
      background: 'rgb(31, 31, 31)',
      inheritedColor: 'rgba(255, 255, 255, 0.85)',
      itemColor: 'rgba(255, 255, 255, 0.85)',
    });
  });

  test('展开按钮、禁用行和批量展开 API 渲染正确详情', async ({ page }) => {
    const scope = page.getByTestId('selection-expand-table');
    const row1 = scope.locator('.s-table-row[data-row-key="1"]');
    const row2 = scope.locator('.s-table-row[data-row-key="2"]');
    const row4 = scope.locator('.s-table-row[data-row-key="4"]');

    await row1.locator('.s-table-expand-trigger').click();
    await expect(page.getByTestId('expanded-1')).toHaveText('Details for person 1');
    await expect(page.getByTestId('expanded-keys')).toHaveText('1');
    await row2.locator('.s-table-expand-trigger').click();
    await expect(page.getByTestId('expanded-keys')).toHaveText('1,2');
    await expect(row4.locator('.s-table-expand-trigger')).toBeDisabled();

    await page.getByTestId('api-collapse-all').click();
    await expect(scope.locator('.s-table-expanded-row')).toHaveCount(0);
    await page.getByTestId('api-expand-all').click();
    await expect(page.getByTestId('expanded-keys')).toHaveText('1,2,3,5');
    await expect(scope.locator('.s-table-expanded-row')).toHaveCount(4);
  });
});

test.describe('框选与右键菜单', () => {
  test('非固定列与右固定列的边界只显示一条边框', async ({ page }) => {
    const scope = page.getByTestId('range-context-table');
    const boundaryCells = scope.locator(
      'thead th[data-column-id="department"], tbody tr[data-row-key="1"] td[data-column-id="department"]'
    );

    await expect(boundaryCells).toHaveCount(2);
    await expect
      .poll(() =>
        boundaryCells.evaluateAll((cells) =>
          cells.map((cell) => getComputedStyle(cell).borderInlineEndWidth)
        )
      )
      .toEqual(['0px', '0px']);

    const fixedCells = scope.locator(
      'thead th[data-column-id="score"], tbody tr[data-row-key="1"] td[data-column-id="score"]'
    );
    await expect(fixedCells).toHaveCount(2);
    const fixedInsetShadows = await fixedCells.evaluateAll((cells) =>
      cells.map((cell) => getComputedStyle(cell).getPropertyValue('--s-shadow-fixed-col').trim())
    );
    expect(fixedInsetShadows).toHaveLength(2);
    expect(fixedInsetShadows.every((shadow) => shadow.startsWith('inset 1px 0 0 '))).toBe(true);
  });

  test('真实鼠标拖动产生矩形范围、边缘 class 和记录集合', async ({ page }) => {
    const scope = page.getByTestId('range-context-table');
    const start = scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="name"]');
    const end = scope.locator('.s-table-row[data-row-key="3"] td[data-column-id="department"]');

    // hover 会先把目标滚入视口；直接读取屏外 boundingBox 后移动鼠标不会触发真实 DOM 事件。
    await start.hover();
    const startBox = await start.boundingBox();
    await end.hover();
    const endBox = await end.boundingBox();
    expect(startBox).not.toBeNull();
    expect(endBox).not.toBeNull();
    await start.hover();
    await page.mouse.down();
    await end.hover({ position: { x: endBox!.width / 2, y: endBox!.height / 2 } });
    await page.mouse.up();

    await expect(page.getByTestId('range-value')).toHaveText(
      JSON.stringify({ startRow: 0, startCol: 1, endRow: 2, endCol: 2 })
    );
    await expect(page.getByTestId('range-records')).toHaveText('1,2,3');
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(6);
    await expect(start).toHaveClass(/s-table-cell-range-edge-top/);
    await expect(start).toHaveClass(/s-table-cell-range-edge-left/);
    await expect(end).toHaveClass(/s-table-cell-range-edge-bottom/);
    await expect(end).toHaveClass(/s-table-cell-range-edge-right/);

    // 不只验证 TanStack 边缘 class，还验证最终视觉：四边方向正确、带框选背景色且优先级高于行 hover、按下 Shift 不叠粗焦点环且不会撑高行。
    const middle = scope.locator('.s-table-row[data-row-key="2"] td[data-column-id="name"]');
    const row2Outside = scope.locator('.s-table-row[data-row-key="2"] td[data-column-id="id"]');
    await middle.hover();
    await expect(row2Outside).toHaveCSS('background-color', 'rgb(245, 245, 245)');
    await page.keyboard.down('Shift');
    const [startVisual, endVisual, middleHoveredVisual, selectedStartBox] = await Promise.all([
      start.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          top: style.getPropertyValue('--s-cell-range-top').trim(),
          left: style.getPropertyValue('--s-cell-range-left').trim(),
          bgColor: style.backgroundColor,
          outline: getComputedStyle(element, '::after').boxShadow,
          focusOverlay: getComputedStyle(element, '::before').boxShadow,
        };
      }),
      end.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          bottom: style.getPropertyValue('--s-cell-range-bottom').trim(),
          right: style.getPropertyValue('--s-cell-range-right').trim(),
          outline: getComputedStyle(element, '::after').boxShadow,
        };
      }),
      middle.evaluate((element) => getComputedStyle(element).backgroundColor),
      start.boundingBox(),
    ]);
    await page.keyboard.up('Shift');
    expect(startVisual).toMatchObject({
      top: '1px',
      left: '1px',
      focusOverlay: 'none',
    });
    expect(startVisual.bgColor).not.toBe('rgb(255, 255, 255)');
    expect(startVisual.bgColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(middleHoveredVisual).toBe(startVisual.bgColor);
    expect(endVisual).toMatchObject({ bottom: '-1px', right: '-1px' });
    expect(startVisual.outline).not.toBe('none');
    expect(endVisual.outline).not.toBe('none');
    expect(selectedStartBox?.height).toBe(startBox?.height);

    await page.getByTestId('clear-range').click();
    await expect(page.getByTestId('range-value')).toHaveText('none');
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(0);
  });

  test('按下 Shift 后重新框选（含松手落在表体外）不会在旧单元格残留焦点蓝框', async ({ page }) => {
    const scope = page.getByTestId('range-context-table');
    const oldCell = scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="name"]');
    const newStart = scope.locator('.s-table-row[data-row-key="2"] td[data-column-id="id"]');
    const newEnd = scope.locator('.s-table-row[data-row-key="4"] td[data-column-id="department"]');

    // 1. 点击旧单元格并按 Shift 触发浏览器 :focus-visible 键盘焦点态
    await oldCell.click();
    await page.keyboard.press('Shift');

    // 2. 在新区域发起拖拽并在表体外松手，验证拖拽期间及松手后旧单元格均不残留焦点蓝框
    const startBox = (await newStart.boundingBox())!;
    const endBox = (await newEnd.boundingBox())!;
    await page.mouse.move(startBox.x + startBox.width / 2, startBox.y + startBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(endBox.x + endBox.width / 2, endBox.y + endBox.height / 2);

    const duringDragOldShadow = await oldCell.evaluate(
      (element) => getComputedStyle(element, '::before').boxShadow
    );
    expect(duringDragOldShadow).toBe('none');

    // 松手在表体外（不触发 tbody click）
    await page.mouse.move(Math.max(2, startBox.x - 20), endBox.y + endBox.height / 2);
    await page.mouse.up();

    await expect(newStart).toBeFocused();
    const afterDragOldShadow = await oldCell.evaluate(
      (element) => getComputedStyle(element, '::before').boxShadow
    );
    const afterDragNewShadow = await newStart.evaluate(
      (element) => getComputedStyle(element, '::before').boxShadow
    );
    expect(afterDragOldShadow).toBe('none');
    expect(afterDragNewShadow).toBe('none');

    // 3. 按下 Escape 保留选区（对齐 Surely Vue），随后按住 Shift 重新拖拽扩展选区，锚点保留在 newStart 且不残留焦点蓝框
    await page.keyboard.press('Escape');
    await expect(scope.locator('.s-table-cell-range-selected')).not.toHaveCount(0);
    const row3Name = scope.locator('.s-table-row[data-row-key="3"] td[data-column-id="name"]');
    const row3Box = (await row3Name.boundingBox())!;
    await page.keyboard.down('Shift');
    await page.mouse.move(row3Box.x + row3Box.width / 2, row3Box.y + row3Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(endBox.x + endBox.width / 2, endBox.y + endBox.height / 2);
    await page.mouse.up();
    await page.keyboard.up('Shift');

    await expect(newStart).toBeFocused();
    const staleStartShadow = await newStart.evaluate(
      (element) => getComputedStyle(element, '::before').boxShadow
    );
    expect(staleStartShadow).toBe('none');
  });

  test('框选后自动显示 cellRangePopover 弹出层计算合计与均值，并支持关闭与重新选区恢复', async ({
    page,
  }) => {
    const scope = page.getByTestId('range-popover-table');
    const popover = page.getByTestId('cell-range-popover-content');
    await expect(popover).toHaveCount(0);

    // 1. 拖拽框选 ID 列前 3 行（1, 2, 3）
    const start = scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="id"]');
    const end = scope.locator('.s-table-row[data-row-key="3"] td[data-column-id="id"]');
    await start.scrollIntoViewIfNeeded();
    const startBox = (await start.boundingBox())!;
    const endBox = (await end.boundingBox())!;
    await page.mouse.move(startBox.x + startBox.width / 2, startBox.y + startBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(endBox.x + endBox.width / 2, endBox.y + endBox.height / 2);
    // 拖拽过程中不遮挡视野
    await expect(popover).toHaveCount(0);
    await page.mouse.up();

    // 2. 松手后弹出层显示且正确计算合计与均值
    await expect(popover).toBeVisible();
    await expect(page.getByTestId('range-popover-summary')).toHaveText('count=3,sum=6,avg=2');
    const popBox = (await popover.boundingBox())!;
    expect(popBox.width).toBeGreaterThan(0);
    expect(popBox.height).toBeGreaterThan(0);

    // 3. 点击关闭仅收起弹出层，不清空选区
    await page.getByTestId('range-popover-close').click();
    await expect(popover).toHaveCount(0);
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(3);

    // 4. 重新拖拽选区（行 2–4：2, 3, 4）→ 弹出层自动恢复并更新计算结果
    const row2 = scope.locator('.s-table-row[data-row-key="2"] td[data-column-id="id"]');
    const row4 = scope.locator('.s-table-row[data-row-key="4"] td[data-column-id="id"]');
    const r2Box = (await row2.boundingBox())!;
    const r4Box = (await row4.boundingBox())!;
    await page.mouse.move(r2Box.x + r2Box.width / 2, r2Box.y + r2Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(r4Box.x + r4Box.width / 2, r4Box.y + r4Box.height / 2);
    await page.mouse.up();

    await expect(popover).toBeVisible();
    await expect(page.getByTestId('range-popover-summary')).toHaveText('count=3,sum=9,avg=3');

    // 5. Escape 不清空选区（对齐 Surely Vue），弹出层继续保持显示
    await row2.press('Escape');
    await expect(popover).toBeVisible();
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(3);
  });

  test('点击/拖拽序号列选中整行并支持 Ctrl+C / Ctrl+V 整行快速复制粘贴与多行平铺', async ({
    page,
    browserName,
  }) => {
    if (browserName === 'chromium') {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    const scope = page.getByTestId('row-copy-paste-table');
    const seqCell = (rowKey: number) =>
      scope.locator(
        `.s-table-row[data-row-key="${rowKey}"] td[data-column-id="S_TABLE_INTERNAL_COLUMN__SEQ"]`
      );
    const cellText = (rowKey: number, colId: string) =>
      scope.locator(`.s-table-row[data-row-key="${rowKey}"] td[data-column-id="${colId}"]`);

    // 1. 点击第 1 行序号格 → 整行业务列高亮（4 列），按 Ctrl+C 复制
    await seqCell(1).scrollIntoViewIfNeeded();
    await seqCell(1).click();
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(4);
    await page.keyboard.press('ControlOrMeta+c');

    // 2. 点击第 3 行序号格，按 Ctrl+V 粘贴 → 只读 ID 保留为 3，其余列更新为第 1 行内容
    await seqCell(3).click();
    await page.keyboard.press('ControlOrMeta+v');
    await expect(cellText(3, 'id')).toHaveText('3');
    await expect(cellText(3, 'name')).toHaveText('Person 1');
    await expect(cellText(3, 'department')).toHaveText('Engineering');
    await expect(cellText(3, 'score')).toHaveText('90');

    // 3. 拖拽第 4–5 行序号格，按 Ctrl+V → 第 1 行平铺写入第 4、5 两行，并保持 8 格高亮
    const seq4Box = (await seqCell(4).boundingBox())!;
    const seq5Box = (await seqCell(5).boundingBox())!;
    await page.mouse.move(seq4Box.x + seq4Box.width / 2, seq4Box.y + seq4Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(seq5Box.x + seq5Box.width / 2, seq5Box.y + seq5Box.height / 2);
    await page.mouse.up();
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(8);

    await page.keyboard.press('ControlOrMeta+v');
    await expect(cellText(4, 'id')).toHaveText('4');
    await expect(cellText(4, 'name')).toHaveText('Person 1');
    await expect(cellText(5, 'id')).toHaveText('5');
    await expect(cellText(5, 'name')).toHaveText('Person 1');
    await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(8);
  });

  test('框选覆盖选择列时按行翻转 Checkbox 选中状态，纯业务列框选不干扰行选择', async ({ page }) => {
    const scope = page.getByTestId('range-row-toggle-table');
    const selectedOutput = scope.getByTestId('range-toggle-selected');
    await expect(selectedOutput).toHaveText('');

    const dragBetween = async (
      start: ReturnType<typeof scope.locator>,
      end: ReturnType<typeof scope.locator>
    ) => {
      await start.scrollIntoViewIfNeeded();
      const startBox = (await start.boundingBox())!;
      const endBox = (await end.boundingBox())!;
      await page.mouse.move(startBox.x + 4, startBox.y + startBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(endBox.x + 4, endBox.y + endBox.height / 2);
      await page.mouse.up();
    };

    // 1. 框选行 1–3（覆盖选择列与 ID 列）→ 选中行 1,2,3
    await dragBetween(
      scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="id"]'),
      scope.locator(
        '.s-table-row[data-row-key="3"] td[data-column-id="S_TABLE_INTERNAL_COLUMN__SELECTION"]'
      )
    );
    await expect(selectedOutput).toHaveText('1,2,3');

    // 2. 再次框选行 2–4（覆盖选择列与 ID 列）→ 行 2,3 取消选中、行 4 选中
    await dragBetween(
      scope.locator('.s-table-row[data-row-key="2"] td[data-column-id="id"]'),
      scope.locator(
        '.s-table-row[data-row-key="4"] td[data-column-id="S_TABLE_INTERNAL_COLUMN__SELECTION"]'
      )
    );
    await expect(selectedOutput).toHaveText('1,4');

    // 3. 仅框选业务列（name → department）→ 不改变行选中状态
    await dragBetween(
      scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="name"]'),
      scope.locator('.s-table-row[data-row-key="2"] td[data-column-id="department"]')
    );
    await expect(selectedOutput).toHaveText('1,4');
  });

  test('Ctrl+C 复制矩形文本，可取消事件返回 false 时禁止复制', async ({ page, browserName }) => {
    if (browserName === 'chromium') {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    } else {
      await page.evaluate(() => {
        let value = '';
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            readText: async () => value,
            writeText: async (nextValue: string) => {
              value = nextValue;
            },
          },
        });
      });
    }
    const scope = page.getByTestId('range-context-table');
    const start = scope.locator('.s-table-row[data-row-key="1"] td[data-column-id="name"]');
    const end = scope.locator('.s-table-row[data-row-key="3"] td[data-column-id="department"]');

    await start.hover();
    const startBox = await start.boundingBox();
    await end.hover();
    const endBox = await end.boundingBox();
    expect(startBox).not.toBeNull();
    expect(endBox).not.toBeNull();
    await start.hover();
    await page.mouse.down();
    await end.hover({ position: { x: endBox!.width / 2, y: endBox!.height / 2 } });
    await page.mouse.up();
    await expect(page.getByTestId('range-value')).toHaveText(
      JSON.stringify({ startRow: 0, startCol: 1, endRow: 2, endCol: 2 })
    );
    await start.focus();
    await expect(start).toBeFocused();
    await page.keyboard.press('Control+C');

    const expected = 'Person 1\tEngineering\nPerson 2\tDesign\nPerson 3\tSales';
    await expect(page.getByTestId('range-copy-event')).toHaveText(
      'keyboard:Person 1\tEngineering|Person 2\tDesign|Person 3\tSales'
    );
    await expect
      .poll(async () =>
        (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')
      )
      .toBe(expected);

    await page.evaluate(() => navigator.clipboard.writeText('unchanged'));
    await page.getByTestId('toggle-copy-block').click();
    await start.focus();
    await page.keyboard.press('Control+C');
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('unchanged');
  });

  test('右键菜单携带可见行上下文并支持操作关闭', async ({ page }) => {
    const scope = page.getByTestId('range-context-table');
    await scope.locator('.s-table-row[data-row-key="3"]').click({ button: 'right' });

    await expect(page.getByTestId('context-menu')).toBeVisible();
    await expect(page.getByTestId('context-row')).toHaveText('3:2');
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(page.getByTestId('context-confirm')).toBeFocused();
    await page.getByTestId('context-confirm').click();
    await expect(page.getByTestId('context-action')).toHaveText('confirmed:3');
    await expect(page.getByTestId('context-menu')).toBeHidden();

    await scope.locator('.s-table-row[data-row-key="2"]').click({ button: 'right' });
    await expect(page.getByTestId('context-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('context-menu')).toBeHidden();
  });
});

test.describe('拖拽与列宽', () => {
  test('默认拖拽句柄在所有尺寸和树层级内居中', async ({ page }) => {
    const scope = page.getByTestId('tree-drag-table');
    for (const size of ['small', 'middle', 'large']) {
      await page.getByTestId('drag-size').selectOption(size);
      const offsets = await scope.locator('.s-table-drag-handle').evaluateAll((handles) =>
        handles.map((handle) => {
          const cell = handle.closest('td')!;
          const h = handle.getBoundingClientRect();
          const c = cell.getBoundingClientRect();
          return {
            x: Math.abs(h.x + h.width / 2 - c.x - c.width / 2),
            y: Math.abs(h.y + h.height / 2 - c.y - c.height / 2),
            display: getComputedStyle(cell).display,
          };
        })
      );
      expect(offsets.length).toBe(4);
      for (const offset of offsets) {
        expect(offset.x).toBeLessThanOrEqual(1);
        expect(offset.y).toBeLessThanOrEqual(1);
        expect(offset.display).toBe('table-cell');
      }
    }
  });

  for (const mode of ['off', 'cell']) {
    test(`树形真实拖拽在 ${mode} 模式不产生文本选区或单元格框选`, async ({ page }) => {
      const scope = page.getByTestId('tree-drag-table');
      await page.getByTestId('drag-range-mode').selectOption(mode);
      const source = scope.locator('.s-table-row[data-row-key="11"] .s-table-drag-handle');
      const target = scope.locator('.s-table-row[data-row-key="2"]');
      await source.hover();
      const box = (await source.boundingBox())!;
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 8, box.y + box.height / 2, { steps: 2 });
      await target.hover();
      await target.hover();
      await expect(target).toHaveClass(/s-table-row-drag-over-inside/);
      await page.mouse.up();
      await expect(page.getByTestId('tree-drop')).toHaveText('11:inside:2');
      expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
      expect(
        await scope.evaluate((el) =>
          Boolean(document.activeElement?.matches('td') && el.contains(document.activeElement))
        )
      ).toBe(false);
      await page.getByTestId('read-drag-range').click();
      await expect(page.getByTestId('tree-drag-range')).toHaveText('none');
      await expect(scope.locator('.s-table-cell-range-selected')).toHaveCount(0);
      await expect(scope.locator('.s-table-row-drag-source, .s-table-row-drag-over')).toHaveCount(
        0
      );
      await expect(page.locator('.s-table-drag-preview')).toHaveCount(0);
    });
  }

  for (const dark of [false, true]) {
    test(`拖拽源、虚线树落点及桥接预览保留${dark ? '局部暗色' : '浅色'}主题`, async ({
      page,
    }, testInfo) => {
      const scope = page.getByTestId('tree-drag-table');
      if (dark) await scope.evaluate((el) => el.classList.add('dark'));
      await scope.scrollIntoViewIfNeeded();
      const source = scope.locator('.s-table-row[data-row-key="1"]');
      const target = scope.locator('.s-table-row[data-row-key="2"]');
      const targetBox = (await target.boundingBox())!;
      const transfer = await page.evaluateHandle(() => new DataTransfer());
      await source
        .locator('.s-table-drag-handle')
        .dispatchEvent('dragstart', { dataTransfer: transfer });
      await target.dispatchEvent('dragover', {
        dataTransfer: transfer,
        clientY: targetBox.y + targetBox.height / 2,
      });
      await expect(source).toHaveClass(/s-table-row-drag-source/);
      await expect(target).toHaveClass(/s-table-row-drag-over-inside/);
      await expect
        .poll(() =>
          source
            .locator('td[data-column-id="name"]')
            .evaluate((el) => getComputedStyle(el).backgroundColor)
        )
        .toBe(dark ? 'rgb(17, 26, 44)' : 'rgb(230, 244, 255)');
      expect(
        await target
          .locator('td[data-column-id="name"]')
          .evaluate((el) => getComputedStyle(el).backgroundImage)
      ).toContain('repeating-linear-gradient');
      expect(
        await target
          .locator('td')
          .first()
          .evaluate((el) => getComputedStyle(el).position)
      ).toBe('sticky');
      await scope.screenshot({
        path: testInfo.outputPath(`row-drag-${dark ? 'dark' : 'light'}.png`),
      });
      await source.dispatchEvent('dragend');
      const header = scope.locator('th[data-column-id="name"]');
      const destination = scope.locator('th[data-column-id="owner"]');
      // 仅关闭 DOM 原生 draggable，保留组件配置，强制真实鼠标走桥接路径。
      await header.evaluate((el) => el.setAttribute('draggable', 'false'));
      await header.hover();
      await page.mouse.down();
      await destination.hover();
      await expect(page.locator('.s-table-drag-preview')).toBeVisible();
      await expect(destination).toHaveClass(/s-table-header-cell-drag-over-after/);
      const indicator = destination.locator('.s-table-column-drop-indicator');
      await expect(indicator).toHaveCount(1);
      await expect(indicator).toHaveClass(/s-table-column-drop-indicator-after/);
      expect(await indicator.evaluate((el) => getComputedStyle(el).zIndex)).toBe('3');
      await expect(page.locator('.s-table-drag-preview')).toHaveCSS(
        'background-color',
        'rgb(255, 255, 255)'
      );
      await page.screenshot({
        path: testInfo.outputPath(`column-drag-${dark ? 'dark' : 'light'}.png`),
      });
      await page.mouse.up();
      await expect(page.locator('.s-table-drag-preview')).toHaveCount(0);
      await header.hover();
      await page.mouse.down();
      await destination.hover();
      await expect(destination).toHaveClass(/s-table-header-cell-drag-over-before/);
      await expect(destination.locator('.s-table-column-drop-indicator')).not.toHaveClass(
        /s-table-column-drop-indicator-after/
      );
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await expect(page.locator('.s-table-drag-preview')).toHaveCount(0);
    });
  }

  test('HTML5 行拖拽重排数据并保留稳定 rowKey', async ({ page }) => {
    const scope = page.getByTestId('drag-resize-table');
    const source = scope.locator('.s-table-row[data-row-key="1"] .s-table-drag-handle');
    const target = scope.locator('.s-table-row[data-row-key="3"]');

    // 明确落在目标行下半区，避免行高奇偶导致中心点落在 before/after 边界上。
    await source.dragTo(target, { targetPosition: { x: 10, y: 35 } });
    await expect(page.getByTestId('drag-event')).toHaveText('0->2');
    await expect.poll(() => publicRowKeys(scope)).toEqual(['2', '3', '1', '4', '5']);
  });

  test('列拖拽更新 TanStack columnOrder 和实际单元格顺序', async ({ page }) => {
    const scope = page.getByTestId('drag-resize-table');
    const nameHeader = scope.locator('th[data-column-id="name"]');
    const scoreHeader = scope.locator('th[data-column-id="score"]');
    await nameHeader.scrollIntoViewIfNeeded();
    const sourceBox = await nameHeader.boundingBox();
    const targetBox = await scoreHeader.boundingBox();
    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();

    const sourceX = sourceBox!.x + sourceBox!.width / 2;
    const sourceY = sourceBox!.y + sourceBox!.height / 2;
    await page.mouse.move(sourceX, sourceY);
    await page.mouse.down();
    // Chromium needs one move inside the source before crossing another draggable header.
    await page.mouse.move(sourceX + 8, sourceY, { steps: 2 });
    await page.mouse.move(
      targetBox!.x + targetBox!.width / 2,
      targetBox!.y + targetBox!.height / 2,
      {
        steps: 5,
      }
    );
    await page.mouse.up();
    await expect(page.getByTestId('column-event')).toHaveText('1->2:id,score,name');

    const userHeaders = scope.locator(
      'th[data-column-id="id"], th[data-column-id="score"], th[data-column-id="name"]'
    );
    await expect(userHeaders).toHaveText(['ID', 'Score', 'Name']);
    const firstRow = renderedRows(scope).first();
    await expect.poll(() => columnTexts(firstRow)).toEqual(['drag', '1', '90', 'Person 1']);
  });

  test('列行拖拽保持清晰源状态并真正触发 FLIP 过渡', async ({ page }) => {
    const scope = page.getByTestId('drag-resize-table');
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
    const nameHeader = scope.locator('th[data-column-id="name"]');
    const scoreHeader = scope.locator('th[data-column-id="score"]');

    // FLIP 走 Web Animations API（合成线程播放 transform），不会派发 transitionrun；
    // 这里在页面侧给被动画的元素打标记，用来断言「确实播放了位移动画」。
    await page.evaluate(() => {
      const prototype = Element.prototype as Element & {
        animate: typeof Element.prototype.animate;
      };
      if (prototype.animate.name === 'flipRecordingAnimate') return;
      const original = prototype.animate;
      const recording = function (this: Element, ...args: Parameters<typeof original>) {
        this.setAttribute('data-flip-animated', 'true');
        return original.apply(this, args);
      };
      Object.defineProperty(recording, 'name', { value: 'flipRecordingAnimate' });
      prototype.animate = recording as typeof original;
    });

    await nameHeader.dispatchEvent('dragstart', { dataTransfer });
    await scoreHeader.dispatchEvent('dragover', { dataTransfer });
    await expect(nameHeader).toHaveClass(/s-table-header-cell-drag-source/);
    // 原生拖拽影像会被浏览器强制叠加透明度，实现改为「隐藏原生影像 + 跟随指针的不透明浮层」，
    // 因此拖拽期间应恰好存在一个列拖拽预览节点。
    await expect(page.locator('.s-table-header-cell-drag-preview')).toHaveCount(1);
    await expect.poll(() => nameHeader.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');

    await scoreHeader.dispatchEvent('drop', { dataTransfer });
    await expect(nameHeader).toHaveAttribute('data-flip-animated', 'true');

    const rowSource = scope.locator('.s-table-row[data-row-key="1"] .s-table-drag-handle');
    const rowTarget = scope.locator('.s-table-row[data-row-key="3"]');
    const rowDataTransfer = await page.evaluateHandle(() => new DataTransfer());

    await rowSource.dispatchEvent('dragstart', { dataTransfer: rowDataTransfer });
    await rowTarget.dispatchEvent('dragover', { dataTransfer: rowDataTransfer });
    const sourceRow = rowSource.locator('xpath=ancestor::tr');
    await expect(sourceRow).toHaveClass(/s-table-row-drag-source/);
    await expect.poll(() => sourceRow.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    await expect
      .poll(() =>
        sourceRow
          .locator('td', { hasText: 'Person 1' })
          .evaluate((el) => getComputedStyle(el).boxShadow)
      )
      .toBe('none');

    await rowTarget.dispatchEvent('drop', { dataTransfer: rowDataTransfer });
    await expect(sourceRow).toHaveAttribute('data-flip-animated', 'true');
  });

  test('拖拽句柄在句柄列内水平与垂直居中', async ({ page }) => {
    const scope = page.getByTestId('drag-resize-table');
    const cell = scope.locator('tbody td:has(> .s-table-drag-handle)').first();
    const metrics = await cell.evaluate((td) => {
      const handle = td.querySelector<HTMLElement>('.s-table-drag-handle')!;
      const cellRect = td.getBoundingClientRect();
      const handleRect = handle.getBoundingClientRect();
      return {
        left: handleRect.left - cellRect.left,
        right: cellRect.right - handleRect.right,
        top: handleRect.top - cellRect.top,
        bottom: cellRect.bottom - handleRect.bottom,
        paddingInline: getComputedStyle(td).paddingInlineStart,
        textAlign: getComputedStyle(td).textAlign,
      };
    });
    expect(metrics.paddingInline).toBe('4px');
    expect(metrics.textAlign).toBe('center');
    expect(Math.abs(metrics.left - metrics.right)).toBeLessThanOrEqual(1);
    expect(Math.abs(metrics.top - metrics.bottom)).toBeLessThanOrEqual(1);
  });

  test('选择列下拉与右键菜单共用 scale-down 入场过渡', async ({ page }) => {
    await page.evaluate(() => {
      const names: string[] = [];
      (window as unknown as { __menuTransitions: string[] }).__menuTransitions = names;
      document.addEventListener(
        'transitionrun',
        (event) => names.push((event as TransitionEvent).propertyName),
        true
      );
    });
    const transitions = () =>
      page.evaluate(() => (window as unknown as { __menuTransitions: string[] }).__menuTransitions);

    const selectionTable = page.getByTestId('selection-expand-table');
    await selectionTable.locator('.s-table-selection-dropdown-trigger').click();
    const selectionMenu = page.locator('.s-table-selection-dropdown-menu');
    await expect(selectionMenu).toBeVisible();
    await expect.poll(transitions).toContain('transform');

    const rangeTable = page.getByTestId('range-context-table');
    await rangeTable.locator('.s-table-row').first().click({ button: 'right' });
    const contextMenu = page.locator('.s-table-context-menu-inner');
    await expect(contextMenu).toBeVisible();
    await expect
      .poll(async () => (await transitions()).filter((name) => name === 'transform').length)
      .toBeGreaterThanOrEqual(2);
  });

  test('指针聚焦滚动容器时不会把焦点和页面滚动劫持到首行', async ({ page }) => {
    const table = page.getByTestId('range-context-table');
    const container = table.locator('.s-table-container');

    await container.scrollIntoViewIfNeeded();
    // 在真实指针事件中聚焦容器，等价于点击横向滚动条触发的聚焦。
    await table.evaluate((element) => {
      const trigger = document.createElement('button');
      trigger.id = 'pointer-focus-trigger';
      trigger.textContent = 'focus container';
      // 固定定位，避免点击按钮本身触发页面滚动，干扰断言。
      trigger.style.cssText = 'position: fixed; top: 8px; left: 8px; z-index: 99999';
      trigger.addEventListener('click', () =>
        element.querySelector<HTMLElement>('.s-table-container')?.focus()
      );
      element.prepend(trigger);
    });
    const before = await page.evaluate(() => window.scrollY);
    await page.locator('#pointer-focus-trigger').click();
    await page.waitForTimeout(100);

    const result = await page.evaluate(() => ({
      pageY: window.scrollY,
      activeClass: document.activeElement?.className ?? '',
    }));
    expect(result.pageY).toBe(before);
    expect(result.activeClass).toContain('s-table-container');
  });

  test('拖动 separator 后提交列宽并派发 resizeEnd', async ({ page }) => {
    const scope = page.getByTestId('drag-resize-table');
    const idHeader = scope.locator('th[data-column-id="id"]');
    const handle = idHeader.getByRole('separator');
    await handle.hover();
    const box = await handle.boundingBox();
    expect(box).not.toBeNull();

    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + 40, box!.y + box!.height / 2, { steps: 5 });
    await page.mouse.up();

    await expect(page.getByTestId('resize-event')).toHaveText('id:130');
    // 表格宽于显式列宽总和时浏览器会按比例扩展 computed width；这里验证组件提交的声明宽度。
    await expect(scope.locator('colgroup col').nth(1)).toHaveAttribute('style', /width: 130px/);

    await handle.focus();
    await handle.press('ArrowRight');
    await expect(handle).toHaveAttribute('aria-valuenow', '140');
    await expect(scope.locator('colgroup col').nth(1)).toHaveAttribute('style', /width: 140px/);
  });
});
