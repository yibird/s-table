<template>
  <nav
    v-if="visible"
    :class="[
      's-pagination',
      `s-pagination-${size}`,
      {
        's-pagination-disabled': disabled,
        's-pagination-compact': compact,
        's-pagination-simple': simple,
      },
    ]"
    :aria-label="pageText"
  >
    <span v-if="showTotal" class="s-pagination-total-text">
      {{ showTotal(total, range) }}
    </span>

    <button
      type="button"
      class="s-pagination-item s-pagination-prev"
      :class="{ 's-pagination-item-disabled': current <= 1 }"
      :disabled="disabled || current <= 1"
      :aria-label="`${pageText} ${Math.max(1, current - 1)}`"
      @click="handlePageClick($event, current - 1)"
    >
      <RenderVNode :value="prevIcon" />
    </button>

    <template v-if="simple">
      <span class="s-pagination-simple-pager">
        <span class="s-pagination-simple-current">{{ current }}</span>
        <span class="s-pagination-simple-separator">/</span>
        <span class="s-pagination-simple-total">{{ totalPages }}</span>
      </span>
    </template>

    <template v-else>
      <template v-for="page in pageList" :key="page.key">
        <button
          v-if="page.type === 'jump-prev'"
          type="button"
          class="s-pagination-item s-pagination-jump-prev"
          :disabled="disabled"
          :aria-label="`${jumpToText} ${Math.max(1, current - 5)} ${pageText}`"
          @click="handlePageClick($event, current - 5)"
        >
          <RenderVNode :value="jumpPrevIcon" />
        </button>
        <button
          v-else-if="page.type === 'jump-next'"
          type="button"
          class="s-pagination-item s-pagination-jump-next"
          :disabled="disabled"
          :aria-label="`${jumpToText} ${Math.min(totalPages, current + 5)} ${pageText}`"
          @click="handlePageClick($event, current + 5)"
        >
          <RenderVNode :value="jumpNextIcon" />
        </button>
        <button
          v-else
          type="button"
          class="s-pagination-item"
          :class="{ 's-pagination-item-active': page.page === current }"
          :disabled="disabled"
          :aria-current="page.page === current ? 'page' : undefined"
          @click="handlePageClick($event, page.page!)"
        >
          {{ page.page }}
        </button>
      </template>
    </template>

    <button
      type="button"
      class="s-pagination-item s-pagination-next"
      :class="{ 's-pagination-item-disabled': current >= totalPages }"
      :disabled="disabled || current >= totalPages"
      :aria-label="`${pageText} ${Math.min(totalPages, current + 1)}`"
      @click="handlePageClick($event, current + 1)"
    >
      <RenderVNode :value="nextIcon" />
    </button>

    <Select
      v-if="showSizeChanger && !simple"
      class="s-pagination-size-changer"
      :model-value="pageSize"
      :options="pageSizeSelectOptions"
      :size="size"
      :disabled="disabled"
      :placeholder="selectPlaceholder"
      :empty-text="selectEmptyText"
      :aria-label="itemsPerPageText"
      @update:model-value="handleSizeChange"
    />

    <span v-if="showQuickJumper && !simple" class="s-pagination-quick-jumper">
      {{ jumpToText }}
      <input
        type="text"
        class="s-pagination-quick-jumper-input"
        :disabled="disabled"
        :aria-label="jumpToText"
        @keydown.enter="handleJump"
      />
      {{ pageText }}
    </span>
  </nav>
</template>

<script setup lang="ts">
import { computed, h } from 'vue';
import { RenderVNode } from '../render-vnode';
import { useComponentSize } from '../useComponentSize';
import { Select } from '../select';
import { showWave } from '../wave';
import { DoubleArrowIcon, ExpandIcon } from '../../components/icon';
import type { PaginationProps } from './types';
import './styles.less';

const props = withDefaults(defineProps<PaginationProps>(), {
  current: 1,
  pageSize: 10,
  total: 0,
  disabled: false,
  compact: false,
  showQuickJumper: false,
  showSizeChanger: false,
  pageSizeOptions: () => [10, 20, 50, 100],
  jumpToText: 'Go to',
  pageText: 'Page',
  itemsPerPageText: 'items/page',
  selectPlaceholder: 'Please select',
  selectEmptyText: 'No data',
  simple: false,
  showLessItems: false,
  hideOnSinglePage: false,
});

const emit = defineEmits<{
  'update:current': [page: number];
  'update:pageSize': [size: number];
  change: [page: number, pageSize: number];
}>();

const size = useComponentSize(() => props.size);

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));

const visible = computed(() => {
  if (props.total <= 0) return false;
  return !props.hideOnSinglePage || totalPages.value > 1;
});

const range = computed<[number, number]>(() => {
  if (props.total <= 0) return [0, 0];
  const start = (props.current - 1) * props.pageSize + 1;
  const end = Math.min(props.current * props.pageSize, props.total);
  return [start, end];
});

const prevIcon = h(ExpandIcon, { style: 'transform:rotate(180deg)' });
const nextIcon = h(ExpandIcon);
/** 省略号项：默认显示 •••，悬浮时替换为双箭头图标。 */
const createJumpIcon = (direction: 'left' | 'right') =>
  h('span', { class: 's-pagination-jump-content' }, [
    h('span', { class: 's-pagination-jump-icon' }, '•••'),
    h(DoubleArrowIcon, { direction, class: 's-pagination-jump-arrow' }),
  ]);
const jumpPrevIcon = createJumpIcon('left');
const jumpNextIcon = createJumpIcon('right');

interface PageItem {
  key: string;
  type: 'page' | 'jump-prev' | 'jump-next';
  page?: number;
}

const pageList = computed<PageItem[]>(() => {
  const total = totalPages.value;
  const cur = props.current;
  // 槽位预算：`showLessItems` 更紧凑（5），默认 7。首/末页与当前页始终在预算内。
  const maxSlots = props.showLessItems ? 5 : 7;

  if (total <= maxSlots) {
    return Array.from({ length: total }, (_, index) => ({
      key: `page-${index + 1}`,
      type: 'page' as const,
      page: index + 1,
    }));
  }

  // 在 [2, total-1] 上放置一个包含当前页的连续窗口。窗口越大越好，但
  // 「首 + 末 + 两侧省略号 + 窗口」的总槽位不得超过预算，否则 showLessItems 反而会
  // 渲染出比默认模式更多的按钮（旧实现固定 cur-1..cur+1，最小也有 6~7 个槽位）。
  let size = maxSlots - 2;
  let start = 2;
  let end = 2;
  for (; size >= 1; size--) {
    // 以当前页为中心，靠近边界时整体贴边，避免窗口越界后再裁剪出偏心的结果。
    const centered = cur - Math.floor((size - 1) / 2);
    start = Math.max(2, Math.min(centered, total - size));
    end = start + size - 1;
    const slots = 2 + (start > 2 ? 1 : 0) + (end < total - 1 ? 1 : 0) + size;
    if (slots <= maxSlots) break;
  }

  const pages: PageItem[] = [{ key: 'page-1', type: 'page', page: 1 }];
  if (start > 2) {
    pages.push({ key: 'jump-prev', type: 'jump-prev' });
  }
  for (let i = start; i <= end; i++) {
    pages.push({ key: `page-${i}`, type: 'page', page: i });
  }
  if (end < total - 1) {
    pages.push({ key: 'jump-next', type: 'jump-next' });
  }
  pages.push({ key: `page-${total}`, type: 'page', page: total });

  return pages;
});

const pageSizeSelectOptions = computed(() =>
  props.pageSizeOptions.map((n) => ({ label: `${n} ${props.itemsPerPageText}`, value: n }))
);

/** 跳转到边界内的目标页，并发出页码变更事件。 */
const goTo = (page: number) => {
  if (props.disabled) return;
  const clamped = Math.max(1, Math.min(page, totalPages.value));
  if (clamped === props.current) return;
  emit('update:current', clamped);
  emit('change', clamped, props.pageSize);
};

/** 页码项点击：播放 antd 风格波纹后跳转。 */
const handlePageClick = (event: MouseEvent, page: number) => {
  if (event.currentTarget instanceof HTMLElement) showWave(event.currentTarget);
  goTo(page);
};

/** 更新每页条数，并同步修正可能越界的当前页。 */
const handleSizeChange = (newSize: string | number | (string | number)[]) => {
  const size = Number(newSize);
  emit('update:pageSize', size);
  // 调整 current 防止越界
  const maxPage = Math.max(1, Math.ceil(props.total / size));
  const newCurrent = Math.min(props.current, maxPage);
  emit('update:current', newCurrent);
  emit('change', newCurrent, size);
};

/** 处理快速跳页输入，并在提交后清空输入框。 */
const handleJump = (event: KeyboardEvent) => {
  if (event.isComposing) return;
  const input = event.target as HTMLInputElement;
  const trimmed = input.value.trim();
  if (/^\d+$/.test(trimmed)) {
    goTo(Number(trimmed));
  }
  input.value = '';
};
</script>
