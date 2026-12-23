import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { createApp, h, nextTick, ref, type App } from 'vue';
import { Popup } from '../../ui/popup';
import { Select, type SelectValue } from '../../ui/select';
import { TablePresentationContextKey } from '../../context/table';

let app: App | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = null;
  host = null;
  vi.restoreAllMocks();
});

describe('Select 下拉交互', () => {
  it('单选值为空时显示 placeholder，不渲染 undefined 文本', () => {
    app = createApp({
      render: () =>
        h(Select, {
          modelValue: undefined,
          placeholder: '请选择',
          options: [{ label: 'A', value: 'a' }],
        }),
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    app.mount(host);

    expect(host.querySelector('.s-select-placeholder')?.textContent?.trim()).toBe('请选择');
    expect(host.textContent).not.toContain('undefined');
  });

  it('多选点Teleport 选项时保持展开，真正点击外部后关闭', async () => {
    const value = ref<SelectValue>([]);
    app = createApp({
      render: () =>
        h(Select, {
          mode: 'multiple',
          modelValue: value.value,
          options: [
            { label: 'A', value: 'a' },
            { label: 'B', value: 'b' },
          ],
          'onUpdate:modelValue': (next: SelectValue) => {
            value.value = next;
          },
        }),
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    app.mount(host);

    host.querySelector<HTMLElement>('.s-select-selector')!.click();
    await nextTick();
    document.querySelector<HTMLElement>('.s-select-item-option')!.click();
    await nextTick();

    expect(value.value).toEqual(['a']);
    expect(host.querySelector('.s-select')?.classList.contains('s-select-open')).toBe(true);

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('.s-select')?.classList.contains('s-select-open')).toBe(false);
  });

  it('Teleport 下拉继承触发节点上的主题变量', async () => {
    app = createApp({
      render: () =>
        h(Select, {
          options: [{ label: 'A', value: 'a' }],
        }),
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    app.mount(host);

    const trigger = host.querySelector<HTMLElement>('.s-select-selector')!;
    trigger.style.setProperty('--s-primary-color', '#0f766e');
    trigger.style.setProperty('--s-color-bg-cell', '#ecfdf5');
    trigger.style.setProperty('--s-custom-demo-token', 'custom-value');
    trigger.click();
    await nextTick();

    // 上一个用例关闭的面板可能仍在离场过渡中，排除离场节点。
    const dropdown = document.querySelector<HTMLElement>(
      '.s-select-dropdown:not(.scale-down-leave-active)'
    )!;
    expect(dropdown.style.getPropertyValue('--s-primary-color')).toBe('#0f766e');
    expect(dropdown.style.getPropertyValue('--s-color-bg-cell')).toBe('#ecfdf5');
    expect(dropdown.style.getPropertyValue('--s-custom-demo-token')).toBe('custom-value');
  });

  it('supports roving keyboard selection and combobox semantics', async () => {
    const value = ref<SelectValue>();
    app = createApp({
      render: () =>
        h(Select, {
          modelValue: value.value,
          ariaLabel: 'Page size',
          options: [
            { label: 'Disabled', value: 'disabled', disabled: true },
            { label: 'A', value: 'a' },
            { label: 'B', value: 'b' },
          ],
          'onUpdate:modelValue': (next: SelectValue) => {
            value.value = next;
          },
        }),
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    app.mount(host);

    const trigger = host.querySelector<HTMLElement>('.s-select-selector')!;
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await nextTick();

    expect(trigger.getAttribute('aria-label')).toBe('Page size');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    expect(document.querySelector('.s-select-item-option-active')?.textContent).toContain('A');

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await nextTick();

    expect(value.value).toBe('b');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('嵌套在 Popup 中时，点击 Teleport 选项不会误关父级 Popup', async () => {
    const popupOpen = ref(true);
    const value = ref<SelectValue>();
    app = createApp({
      render: () =>
        h(
          Popup,
          {
            open: popupOpen.value,
            popupClass: 'nested-parent-popup',
            onOpenChange: (next: boolean) => (popupOpen.value = next),
          },
          {
            trigger: () => h('button', { type: 'button', class: 'parent-trigger' }, 'Open'),
            default: () =>
              h(Select, {
                modelValue: value.value,
                options: [
                  { label: 'One', value: '1' },
                  { label: 'Two', value: '2' },
                ],
                'onUpdate:modelValue': (next: SelectValue) => (value.value = next),
              }),
          }
        ),
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    app.mount(host);
    await nextTick();

    const selectTrigger = document.querySelector<HTMLElement>('.s-select-selector')!;
    selectTrigger.click();
    await nextTick();

    const dropdown = document.querySelector<HTMLElement>(
      '.s-select-dropdown:not(.scale-down-leave-active)'
    )!;
    const option = dropdown.querySelector<HTMLElement>('.s-select-item-option')!;
    option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    option.click();
    await nextTick();

    expect(value.value).toBe('1');
    expect(popupOpen.value).toBe(true);
  });

  it('触发器聚焦时无需 hover 也显示清除按钮，且点击可正常清空', async () => {
    const value = ref<SelectValue>('a');
    app = createApp({
      render: () =>
        h(Select, {
          modelValue: value.value,
          allowClear: true,
          options: [{ label: 'A', value: 'a' }],
          'onUpdate:modelValue': (next: SelectValue) => (value.value = next),
        }),
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    app.mount(host);

    const trigger = host.querySelector<HTMLElement>('.s-select-selector')!;
    expect(host.querySelector('.s-select-clear')).toBeNull();
    trigger.dispatchEvent(new FocusEvent('focus'));
    await nextTick();

    const clearBtn = host.querySelector<HTMLElement>('.s-select-clear')!;
    expect(clearBtn).not.toBeNull();
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    clearBtn.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    clearBtn.click();
    await nextTick();
    expect(value.value).toBe('');
  });

  it('键盘切换选项时滚动激活项进入可视区', async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      app = createApp({
        render: () =>
          h(Select, {
            options: Array.from({ length: 20 }, (_, i) => ({
              label: `Opt ${i}`,
              value: i,
            })),
          }),
      });
      host = document.createElement('div');
      document.body.appendChild(host);
      app.mount(host);

      const trigger = host.querySelector<HTMLElement>('.s-select-selector')!;
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await nextTick();
      await nextTick();
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

      scrollIntoView.mockClear();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      await nextTick();
      await nextTick();
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('优先使用自身 getPopupContainer，其次继承表格上下文容器', async () => {
    const tableContainer = document.createElement('div');
    const customContainer = document.createElement('div');
    document.body.append(tableContainer, customContainer);
    try {
      app = createApp({
        render: () =>
          h('div', [
            h(Select, {
              class: 'from-context',
              options: [{ label: 'Ctx', value: 'ctx' }],
            }),
            h(Select, {
              class: 'from-prop',
              getPopupContainer: () => customContainer,
              options: [{ label: 'Prop', value: 'prop' }],
            }),
          ]),
      });
      app.provide(TablePresentationContextKey, {
        styles: ref(undefined),
        classes: ref(undefined),
        getColumnById: () => undefined,
        fixedColumnStyles: ref(new Map()),
        getPopupContainer: () => tableContainer,
      });
      host = document.createElement('div');
      document.body.appendChild(host);
      app.mount(host);

      host.querySelector<HTMLElement>('.from-context .s-select-selector')!.click();
      await nextTick();
      expect(tableContainer.querySelector('.s-select-dropdown')?.textContent).toContain('Ctx');

      host.querySelector<HTMLElement>('.from-prop .s-select-selector')!.click();
      await nextTick();
      expect(customContainer.querySelector('.s-select-dropdown')?.textContent).toContain('Prop');
    } finally {
      tableContainer.remove();
      customContainer.remove();
    }
  });
});
