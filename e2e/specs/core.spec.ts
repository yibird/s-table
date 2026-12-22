import { expect, openFixture, test } from '../support/test';
import { normalizeColor, publicRowKeys, renderedRows } from '../support/table';

test.beforeEach(async ({ page }) => {
  await openFixture(page, 'core');
});

test.describe('核心数据管道', () => {
  test('未配置宽度的列平分并铺满表格', async ({ page }) => {
    const scope = page.getByTestId('equal-width-table');
    const metrics = await scope.locator('table').evaluate((table) => {
      const widths = Array.from(
        table.querySelectorAll('thead th[data-column-id]'),
        (cell) => cell.getBoundingClientRect().width
      );

      return {
        tableWidth: table.getBoundingClientRect().width,
        widths,
        declaredColWidths: Array.from(table.querySelectorAll('colgroup col'), (col) =>
          col.getAttribute('style')
        ),
      };
    });

    expect(metrics.declaredColWidths).toEqual([null, null, null, null]);
    expect(metrics.widths).toHaveLength(4);
    expect(Math.max(...metrics.widths) - Math.min(...metrics.widths)).toBeLessThanOrEqual(1);
    expect(metrics.widths.reduce((total, width) => total + width, 0)).toBeCloseTo(
      metrics.tableWidth,
      0
    );
  });

  test('渲染表头、数据、汇总和页脚', async ({ page }) => {
    const pipeline = page.getByTestId('pipeline-table');
    await expect(pipeline.locator('th[data-column-id]')).toHaveCount(4);
    await expect(renderedRows(pipeline)).toHaveCount(12);
    await expect(renderedRows(pipeline).first()).toContainText('User 01');

    const state = page.getByTestId('state-table');
    await expect(state.locator('.s-table-summary-row')).toContainText('Summary');
    await expect(state.locator('.s-table-summary-row')).toContainText('3');
    await expect(page.getByTestId('custom-footer')).toHaveText('Fixture footer');
  });

  test('keyboard entry and popup semantics remain accessible', async ({ page }) => {
    const pipeline = page.getByTestId('pipeline-table');
    const container = pipeline.locator('.s-table-container');
    await container.focus();
    await expect(pipeline.locator('tbody td[data-column-id]').first()).toBeFocused();

    const filter = pipeline.locator('th[data-column-id="department"] .s-table-filter-trigger');
    await expect(filter).toHaveAttribute('aria-expanded', 'false');
    await filter.press('Enter');
    await expect(filter).toHaveAttribute('aria-expanded', 'true');
    const firstFilterOption = page
      .locator('.s-table-filter-dropdown-menu-item input[type="checkbox"]')
      .first();
    await firstFilterOption.focus();
    await firstFilterOption.press('Space');
    await page.locator('.s-table-filter-dropdown').press('Escape');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveAttribute('aria-expanded', 'false');

    const search = pipeline.locator('th[data-column-id="name"] .s-table-search-trigger');
    await search.press('Enter');
    await expect(search).toHaveAttribute('aria-expanded', 'true');
    await page.locator('.s-table-search-input').press('Escape');
    await expect(search).toBeFocused();
  });

  test('鼠标和键盘排序同步 aria-sort 与行模型', async ({ page }) => {
    const pipeline = page.getByTestId('pipeline-table');
    const scoreHeader = pipeline.locator('th[data-column-id="score"]');
    const scoreTitle = scoreHeader.locator('.s-table-cell-title');

    await scoreTitle.click();
    await expect(scoreHeader).toHaveAttribute('aria-sort', 'ascending');
    await expect
      .poll(() => publicRowKeys(pipeline))
      .toEqual(['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1']);

    // 悬停到已激活的排序触发器时，激活箭头应继续保持主色高亮，仅未激活箭头切换为悬停深灰。
    const sorter = scoreHeader.locator('.s-table-column-sorter');
    await sorter.hover();
    await expect(sorter.locator('.s-table-column-sorter-up')).toHaveCSS(
      'color',
      'rgb(22, 119, 255)'
    );
    await expect(sorter.locator('.s-table-column-sorter-down')).toHaveCSS(
      'color',
      'rgb(89, 89, 89)'
    );

    await scoreTitle.press('Enter');
    await expect(scoreHeader).toHaveAttribute('aria-sort', 'descending');
    await expect(renderedRows(pipeline).first()).toHaveAttribute('data-row-key', '1');

    await scoreTitle.press('Space');
    await expect(scoreHeader).toHaveAttribute('aria-sort', 'none');
    await expect(renderedRows(pipeline).first()).toHaveAttribute('data-row-key', '1');
  });

  test('过滤与搜索按 TanStack 数据管道组合并可重置', async ({ page }) => {
    const pipeline = page.getByTestId('pipeline-table');
    const departmentHeader = pipeline.locator('th[data-column-id="department"]');

    await departmentHeader.locator('.s-table-filter-trigger').click();
    const filterDropdown = page.locator('.s-table-filter-dropdown');
    await expect(filterDropdown.locator('.s-table-filter-dropdown-btn-reset')).toHaveClass(
      /s-btn-default/
    );
    await expect(filterDropdown.locator('.s-table-filter-dropdown-btn-confirm')).toHaveClass(
      /s-btn-primary/
    );
    await filterDropdown
      .locator('.s-table-filter-dropdown-menu-item', { hasText: 'Engineering' })
      .click();
    await filterDropdown.locator('.s-table-filter-dropdown-btn-confirm').click();

    await expect(renderedRows(pipeline)).toHaveCount(3);
    await expect.poll(() => publicRowKeys(pipeline)).toEqual(['1', '5', '9']);
    await expect(departmentHeader.locator('.s-table-filter-trigger')).toHaveClass(/active/);

    const nameHeader = pipeline.locator('th[data-column-id="name"]');
    await expect(nameHeader.locator('.s-table-search-trigger svg')).toHaveAttribute('width', '16');
    await nameHeader.locator('.s-table-search-trigger').click();
    const searchInput = page.locator('.s-table-search-input');
    await expect(searchInput).toBeFocused();
    await searchInput.fill('User 05');
    await searchInput.press('Enter');

    await expect(renderedRows(pipeline)).toHaveCount(1);
    await expect(renderedRows(pipeline).first()).toHaveAttribute('data-row-key', '5');
    await expect(nameHeader.locator('.s-table-search-trigger')).toHaveClass(/active/);

    await page.getByTestId('clear-pipeline').click();
    await expect(renderedRows(pipeline)).toHaveCount(12);
    await expect(departmentHeader.locator('.s-table-filter-trigger')).not.toHaveClass(/active/);
    await expect(nameHeader.locator('.s-table-search-trigger')).not.toHaveClass(/active/);
  });

  test('暗黑模式覆盖过滤与搜索浮层的控件和分隔线', async ({ page }) => {
    await page.locator('html').evaluate((element) => element.classList.add('dark'));
    const pipeline = page.getByTestId('pipeline-table');

    await pipeline.locator('th[data-column-id="department"] .s-table-filter-trigger').click();
    const filterDropdown = page.locator('.s-table-filter-dropdown');
    const filterStyles = await filterDropdown.evaluate((element) => {
      const reset = element.querySelector('.s-table-filter-dropdown-btn-reset');
      const confirm = element.querySelector('.s-table-filter-dropdown-btn-confirm');
      const checkbox = element.querySelector('.s-checkbox-inner');
      const footer = element.querySelector('.s-table-filter-dropdown-footer');
      if (!reset || !confirm || !checkbox || !footer) throw new Error('过滤面板结构不完整');

      return {
        panelBackground: getComputedStyle(element).backgroundColor,
        resetBackground: getComputedStyle(reset).backgroundColor,
        resetBorder: getComputedStyle(reset).borderColor,
        resetColor: getComputedStyle(reset).color,
        confirmBackground: getComputedStyle(confirm).backgroundColor,
        checkboxBackground: getComputedStyle(checkbox).backgroundColor,
        checkboxBorder: getComputedStyle(checkbox).borderColor,
        footerBorder: getComputedStyle(footer).borderTopColor,
      };
    });
    expect(filterStyles).toEqual({
      panelBackground: 'rgb(31, 31, 31)',
      resetBackground: 'rgb(20, 20, 20)',
      resetBorder: 'rgb(66, 66, 66)',
      resetColor: 'rgba(255, 255, 255, 0.85)',
      confirmBackground: 'rgb(22, 104, 220)',
      checkboxBackground: 'rgb(20, 20, 20)',
      checkboxBorder: 'rgb(66, 66, 66)',
      footerBorder: 'rgb(48, 48, 48)',
    });

    await filterDropdown.locator('.s-table-filter-dropdown-btn-reset').click();
    await pipeline.locator('th[data-column-id="name"] .s-table-search-trigger').click();
    const searchDropdown = page.locator('.s-table-search-dropdown');
    const searchStyles = await searchDropdown.evaluate((element) => {
      const input = element.querySelector('.s-table-search-input');
      const reset = element.querySelector('.s-table-search-dropdown-btn-reset');
      const footer = element.querySelector('.s-table-search-dropdown-footer');
      if (!input || !reset || !footer) throw new Error('搜索面板结构不完整');

      return {
        panelBackground: getComputedStyle(element).backgroundColor,
        inputBackground: getComputedStyle(input).backgroundColor,
        inputColor: getComputedStyle(input).color,
        resetBackground: getComputedStyle(reset).backgroundColor,
        resetBorder: getComputedStyle(reset).borderColor,
        footerBorder: getComputedStyle(footer).borderTopColor,
      };
    });
    expect(searchStyles).toEqual({
      panelBackground: 'rgb(31, 31, 31)',
      // 搜索框在浮层内改为透明底，避免在 elevated 表面上出现第二层色块。
      inputBackground: 'rgba(0, 0, 0, 0)',
      inputColor: 'rgba(255, 255, 255, 0.85)',
      resetBackground: 'rgb(20, 20, 20)',
      resetBorder: 'rgb(66, 66, 66)',
      footerBorder: 'rgb(48, 48, 48)',
    });
  });
});

test.describe('分页和动态状态', () => {
  test('暗黑模式覆盖页码、快速跳转和 page size 下拉面板', async ({ page }) => {
    await page.locator('html').evaluate((element) => element.classList.add('dark'));
    const pagination = page.getByTestId('pagination-table').locator('.s-pagination');

    await expect
      .poll(async () => {
        const raw = await pagination.locator('.s-pagination-item-active').evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            backgroundColor: style.backgroundColor,
            borderColor: style.borderColor,
            color: style.color,
          };
        });
        return {
          backgroundColor: normalizeColor(raw.backgroundColor),
          borderColor: normalizeColor(raw.borderColor),
          color: normalizeColor(raw.color),
        };
      })
      .toEqual({
        backgroundColor: 'rgb(20, 20, 20)',
        // 暗色下 `--_s-primary-text` 是「主色 72% + 白」的高亮变体，保证在 #141414 上达到 AA。
        borderColor: 'rgb(87, 146, 230)',
        color: 'rgb(87, 146, 230)',
      });

    const inputStyles = await pagination
      .locator('.s-pagination-quick-jumper-input')
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return { backgroundColor: style.backgroundColor, color: style.color };
      });
    expect(inputStyles).toEqual({
      backgroundColor: 'rgb(20, 20, 20)',
      color: 'rgba(255, 255, 255, 0.85)',
    });

    await pagination.locator('.s-select-selector').click();
    const dropdownStyles = await page.locator('.s-select-dropdown').evaluate((element) => {
      const style = getComputedStyle(element);
      const option = element.querySelector('.s-select-item-option');
      return {
        backgroundColor: style.backgroundColor,
        optionColor: option ? getComputedStyle(option).color : '',
      };
    });
    expect(dropdownStyles).toEqual({
      backgroundColor: 'rgb(31, 31, 31)',
      optionColor: 'rgba(255, 255, 255, 0.85)',
    });
  });

  test('UI 与 loading 优先跟随表格实例主色', async ({ page }) => {
    const paginationTable = page.getByTestId('pagination-table');
    const state = page.getByTestId('state-table');
    for (const scope of [paginationTable, state, page.getByTestId('loading-demo')]) {
      await scope.locator('.s-table').evaluate((element) => {
        (element as HTMLElement).style.setProperty('--s-primary-color', '#7c3aed');
      });
    }
    const activePage = paginationTable.locator('.s-pagination-item-active');
    await expect(activePage).toHaveCSS('color', 'rgb(124, 58, 237)');
    await expect(activePage).toHaveCSS('border-color', 'rgb(124, 58, 237)');
    await paginationTable.locator('.s-select-selector').click();
    const selectedOption = page.locator('.s-select-item-option-selected');
    await expect(selectedOption).toHaveCSS('color', 'rgb(124, 58, 237)');
    const background = await selectedOption.evaluate((element) => {
      const expected = document.createElement('span');
      expected.style.backgroundColor = 'color-mix(in srgb, rgb(124, 58, 237) 10%, transparent)';
      element.appendChild(expected);
      const colors = [
        getComputedStyle(element).backgroundColor,
        getComputedStyle(expected).backgroundColor,
      ];
      expected.remove();
      return colors;
    });
    expect(background[0]).toBe(background[1]);
    await page.keyboard.press('Escape');
    await page.getByTestId('toggle-loading').click();
    await page.getByTestId('toggle-loading-content').click();
    await expect
      .poll(() =>
        state
          .locator('.s-table-loading-dot')
          .first()
          .evaluate((element) => getComputedStyle(element, '::after').backgroundColor)
      )
      .toBe('rgb(124, 58, 237)');
    await expect(page.getByTestId('loading-demo').locator('.sync-loading-icon')).toHaveCSS(
      'color',
      'rgb(124, 58, 237)'
    );
  });

  test('翻页、快速跳页和 page size 切换保持正确边界', async ({ page }) => {
    const paginationTable = page.getByTestId('pagination-table');
    const pagination = paginationTable.locator('.s-pagination');

    await expect(renderedRows(paginationTable)).toHaveCount(10);
    await expect(renderedRows(paginationTable).first()).toHaveAttribute('data-row-key', '1');
    await pagination.locator('.s-pagination-next').click();
    await expect(renderedRows(paginationTable).first()).toHaveAttribute('data-row-key', '11');
    await expect(pagination.locator('.s-pagination-item-active')).toHaveText('2');

    await pagination.locator('.s-pagination-quick-jumper-input').fill('3');
    await pagination.locator('.s-pagination-quick-jumper-input').press('Enter');
    await expect(renderedRows(paginationTable).first()).toHaveAttribute('data-row-key', '21');

    await pagination.locator('.s-select-selector').click();
    const sizeDropdown = page.locator('.s-select-dropdown');
    await expect
      .poll(() => sizeDropdown.evaluate((element) => getComputedStyle(element).gap))
      .toBe('2px');
    await sizeDropdown.locator('.s-select-item-option', { hasText: '20 条/页' }).click();
    await expect(renderedRows(paginationTable)).toHaveCount(12);
    await expect(pagination.locator('.s-pagination-item-active')).toHaveText('2');
    await expect(pagination.locator('.s-pagination-total-text')).toHaveText('21-32 / 32');
  });

  test('内置 loading 适配尺寸、主题和减少动态效果设置', async ({ page }, testInfo) => {
    const state = page.getByTestId('state-table');
    await page.getByTestId('toggle-loading').click();
    await page.getByTestId('toggle-loading-content').click();
    const spin = state.locator('.s-table-loading-spin');
    await expect(spin).toBeVisible();
    await expect(state.locator('.s-table-loading-dot')).toHaveCount(4);
    await expect(state.getByRole('status')).toHaveAttribute('aria-label', '加载中');
    for (const [size, width] of [
      ['small', 22],
      ['middle', 28],
      ['large', 34],
    ] as const) {
      await page.getByTestId('loading-size').selectOption(size);
      await expect(spin).toHaveCSS('width', `${width}px`);
    }
    await page.getByTestId('loading-size').selectOption('middle');
    const dot = state.locator('.s-table-loading-dot').first();
    expect(
      await dot.evaluate((element) => getComputedStyle(element, '::after').animationName)
    ).toContain('s-table-loading-dot-pulse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect
      .poll(() => dot.evaluate((element) => getComputedStyle(element, '::after').animationName))
      .toBe('none');
    await expect(state.locator('.s-table-loading')).toHaveCSS('animation-name', 'none');
    for (const theme of ['light', 'dark']) {
      await page.evaluate(
        (value) => document.documentElement.setAttribute('data-theme', value),
        theme
      );
      await expect(state.locator('.s-table-loading')).toHaveCSS(
        'background-color',
        theme === 'dark' ? 'rgba(20, 20, 20, 0.72)' : 'rgba(255, 255, 255, 0.72)'
      );
      await testInfo.attach(`loading-${theme}`, {
        body: await state.locator('.s-table').screenshot(),
        contentType: 'image/png',
      });
    }
    await page.getByTestId('toggle-loading-content').click();
    await expect(page.getByTestId('custom-loading')).toBeVisible();
    await expect(spin).toHaveCount(0);
    await page.getByTestId('toggle-loading').click();
    await expect(state.locator('.s-table-loading')).toHaveCount(0);
    await expect(renderedRows(state)).toHaveCount(3);
  });

  test('自定义加载示例适配明暗主题和窄屏', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const demo = page.getByTestId('loading-demo');
    const panel = demo.locator('.sync-loading');
    for (const theme of ['light', 'dark']) {
      await page.evaluate(
        (value) => document.documentElement.setAttribute('data-theme', value),
        theme
      );
      await expect(panel).toBeVisible();
      await expect(panel).toHaveCSS(
        'background-color',
        theme === 'dark' ? 'rgb(20, 20, 20)' : 'rgb(255, 255, 255)'
      );
      const panelBox = await panel.boundingBox();
      const overlayBox = await demo.locator('.s-table-loading').boundingBox();
      expect(panelBox!.x).toBeGreaterThanOrEqual(overlayBox!.x);
      expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(overlayBox!.x + overlayBox!.width);
      expect(
        await demo
          .locator('.sync-loading-progress')
          .evaluate((element) => getComputedStyle(element, '::after').animationName)
      ).toBe('none');
      await testInfo.attach(`custom-loading-${theme}`, {
        body: await demo.locator('.s-table').screenshot(),
        contentType: 'image/png',
      });
    }
  });

  test('loading、空状态、不可变数据更新和动态 renderer 都会刷新', async ({ page }) => {
    const state = page.getByTestId('state-table');

    await page.getByTestId('toggle-loading').click();
    await expect(page.getByTestId('custom-loading')).toBeVisible();
    await page.getByTestId('toggle-loading').click();
    await expect(page.getByTestId('custom-loading')).toBeHidden();

    await page.getByTestId('clear-data').click();
    await expect(page.getByTestId('custom-empty')).toBeVisible();
    await expect(renderedRows(state)).toHaveCount(0);

    await page.getByTestId('reset-data').click();
    await page.getByTestId('replace-row').click();
    await expect(renderedRows(state).first()).toContainText('Replaced Row');

    await page.getByTestId('update-row').click();
    await expect(renderedRows(state).first()).toContainText('Updated Row');
    await page.getByTestId('toggle-renderer').click();
    await expect(renderedRows(state).first()).toContainText('UPDATED ROW');
  });
});

test('过滤与搜索面板使用统一的 scale-down 入场过渡', async ({ page }) => {
  const scope = page.getByTestId('pipeline-table');
  // 过渡只有 0.2s，监听 transitionrun 可在过渡实际开始时稳定捕获属性名。
  await page.evaluate(() => {
    const names: string[] = [];
    (window as unknown as { __dropdownTransitions: string[] }).__dropdownTransitions = names;
    document.addEventListener(
      'transitionrun',
      (event) => names.push((event as TransitionEvent).propertyName),
      true
    );
  });
  const transitions = () =>
    page.evaluate(
      () => (window as unknown as { __dropdownTransitions: string[] }).__dropdownTransitions
    );

  await scope.locator('.s-table-filter-trigger').click();
  const filterPanel = page.locator('.s-table-filter-dropdown');
  await expect(filterPanel).toBeVisible();
  await expect.poll(transitions).toContain('transform');

  await scope.locator('.s-table-search-trigger').click();
  const searchPanel = page.locator('.s-table-search-dropdown');
  await expect(searchPanel).toBeVisible();
  await expect
    .poll(async () => (await transitions()).filter((name) => name === 'transform').length)
    .toBeGreaterThanOrEqual(2);
});

test('窄视口下表格保留内部滚动且页面不产生横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();

  const state = page.getByTestId('state-table');
  const metrics = await state.locator('.s-table-container').evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    bodyScrollWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }));

  expect(metrics.scrollWidth).toBeGreaterThanOrEqual(metrics.clientWidth);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.viewportWidth);
  await expect(state.locator('th[data-column-id="id"]')).toBeVisible();
});

test('空状态垂直居中且无底部边框线（普通表、虚拟表、汇总表）', async ({ page }) => {
  for (const testId of ['empty-fixed-table', 'empty-virtual-table', 'empty-summary-table']) {
    const scope = page.getByTestId(testId);
    const metrics = await scope.locator('.s-table-container').evaluate((container) => {
      const thead = container.querySelector('thead')!;
      const tfoot = container.querySelector('tfoot');
      const cell = container.querySelector<HTMLElement>('.s-table-empty-cell')!;
      const empty = container.querySelector<HTMLElement>('.s-table-empty')!;
      const containerRect = container.getBoundingClientRect();
      const theadRect = thead.getBoundingClientRect();
      const tfootRect = tfoot?.getBoundingClientRect() ?? null;
      const emptyRect = empty.getBoundingClientRect();
      const cellStyle = getComputedStyle(cell);
      const bodyTop = theadRect.bottom;
      const bodyBottom = tfootRect ? tfootRect.top : containerRect.top + container.clientHeight;
      return {
        borderBottomWidth: cellStyle.borderBottomWidth,
        theadHeight: theadRect.height,
        tfootHeight: tfootRect?.height ?? 0,
        emptyCenterY: emptyRect.top + emptyRect.height / 2,
        expectedCenterY: (bodyTop + bodyBottom) / 2,
        scrollHeight: container.scrollHeight,
        clientHeight: container.clientHeight,
      };
    });

    expect(metrics.borderBottomWidth).toBe('0px');
    expect(metrics.theadHeight).toBeLessThan(60);
    if (testId === 'empty-summary-table') {
      expect(metrics.tfootHeight).toBeGreaterThan(20);
      expect(metrics.tfootHeight).toBeLessThan(60);
    }
    expect(Math.abs(metrics.emptyCenterY - metrics.expectedCenterY)).toBeLessThanOrEqual(2);
    expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  }
});

test('局部主题色覆盖时 checkbox、radio 与分页器交互态全部跟随主色', async ({ page }) => {
  const scope = page.getByTestId('scoped-theme-scope');
  const checkboxTable = page.getByTestId('scoped-theme-checkbox-table');
  const radioTable = page.getByTestId('scoped-theme-radio-table');

  const resolveColor = async (expr: string) =>
    scope.evaluate((el, value) => {
      const probe = document.createElement('span');
      probe.style.color = value;
      el.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    }, expr);

  const expectedHover = await resolveColor('color-mix(in srgb, #0f766e 82%, white)');
  const expectedDarkText = await resolveColor('color-mix(in srgb, #0f766e 72%, white)');

  const checkedBox = checkboxTable.locator('.s-checkbox-wrapper-checked').first();
  const uncheckedBox = checkboxTable
    .locator('tbody .s-checkbox-wrapper:not(.s-checkbox-wrapper-checked)')
    .first();
  await expect(checkedBox.locator('.s-checkbox-inner')).toHaveCSS(
    'background-color',
    'rgb(15, 118, 110)'
  );
  await checkedBox.hover();
  await expect(checkedBox.locator('.s-checkbox-inner')).toHaveCSS(
    'background-color',
    expectedHover
  );
  await expect(checkedBox.locator('.s-checkbox-inner')).toHaveCSS('border-color', expectedHover);
  await uncheckedBox.hover();
  await expect(uncheckedBox.locator('.s-checkbox-inner')).toHaveCSS(
    'border-color',
    'rgb(15, 118, 110)'
  );

  const checkedRadio = radioTable.locator('.s-radio-wrapper-checked').first();
  const uncheckedRadio = radioTable
    .locator('tbody .s-radio-wrapper:not(.s-radio-wrapper-checked)')
    .first();
  await expect(checkedRadio.locator('.s-radio-inner')).toHaveCSS(
    'border-color',
    'rgb(15, 118, 110)'
  );
  await checkedRadio.hover();
  await expect(checkedRadio.locator('.s-radio-inner')).toHaveCSS('border-color', expectedHover);
  await uncheckedRadio.hover();
  await expect(uncheckedRadio.locator('.s-radio-inner')).toHaveCSS(
    'border-color',
    'rgb(15, 118, 110)'
  );

  const activePage = checkboxTable.locator('.s-pagination-item-active');
  await expect(activePage).toHaveCSS('color', 'rgb(15, 118, 110)');
  await expect(activePage).toHaveCSS('border-color', 'rgb(15, 118, 110)');
  const secondPage = checkboxTable.locator('.s-pagination-item', { hasText: '2' });
  await secondPage.hover();
  // 与 Antdv Next 一致：未激活页码默认无边框，hover 仅呈现柔和背景反馈；主色仅作用于激活页码。
  await expect(secondPage).toHaveCSS('border-color', 'rgba(0, 0, 0, 0)');
  await expect(secondPage).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.04)');

  // 显式覆写派生变量时，用户指定值应高于自动派生色。
  await scope.evaluate((el) => {
    (el as HTMLElement).style.setProperty('--s-primary-color-hover', 'rgb(255, 0, 128)');
  });
  await checkedBox.hover();
  await expect(checkedBox.locator('.s-checkbox-inner')).toHaveCSS(
    'background-color',
    'rgb(255, 0, 128)'
  );

  // 暗色模式下局部主色仍同色相提亮，不回退到默认蓝色。
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await expect(activePage).toHaveCSS('color', expectedDarkText);
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
});
