import { h, type FunctionalComponent } from 'vue';

export interface STableIconProps {
  /** 图标尺寸（宽高相同）。 */
  size?: number | string;
  /** 附加类名。 */
  className?: string;
}

const createPathIcon = (
  viewBox: string,
  d: string,
  defaultSize: number | string = '1em'
): FunctionalComponent<STableIconProps> => {
  const Icon: FunctionalComponent<STableIconProps> = (props) => {
    const size = props.size ?? defaultSize;
    return h(
      'svg',
      {
        class: ['s-table-icon', props.className],
        viewBox,
        width: size,
        height: size,
        fill: 'currentColor',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      [h('path', { d })]
    );
  };
  Icon.props = ['size', 'className'];
  return Icon;
};

export const ArrowDownIcon = createPathIcon(
  '64 64 896 896',
  'M884 256h-75c-5.1 0-9.9 2.5-12.9 6.6L512 654.2 227.9 262.6c-3-4.1-7.8-6.6-12.9-6.6h-75c-6.5 0-10.3 7.4-6.5 12.7l352.6 486.1c12.8 17.6 39 17.6 51.7 0l352.6-486.1c3.9-5.3.1-12.7-6.4-12.7z'
);

export const CaretDownIcon = createPathIcon(
  '0 0 1024 1024',
  'M840.4 300H183.6c-19.7 0-30.7 20.8-18.5 35l328.4 380.8c9.4 10.9 27.5 10.9 37 0L858.9 335c12.2-14.2 1.2-35-18.5-35z'
);

export const CaretUpIcon = createPathIcon(
  '0 0 1024 1024',
  'M858.9 689L530.5 308.2c-9.4-10.9-27.5-10.9-37 0L165.1 689c-12.2 14.2-1.2 35 18.5 35h656.8c19.7 0 30.7-20.8 18.5-35z'
);

export const ExpandIcon = createPathIcon(
  '64 64 896 896',
  'M765.7 486.8L314.9 134.7A7.97 7.97 0 00302 141v77.3c0 4.9 2.3 9.6 6.1 12.6l360 281.1-360 281.1c-3.9 3-6.1 7.7-6.1 12.6V883c0 6.7 7.7 10.4 12.9 6.3l450.8-352.1a31.96 31.96 0 000-50.4z'
);

export const FilterIcon = createPathIcon(
  '64 64 896 896',
  'M349 838c0 17.7 14.2 32 31.8 32h262.4c17.6 0 31.8-14.3 31.8-32V642H349v196zm531.1-684H143.9c-24.5 0-39.8 26.7-27.5 48l221.3 376h348.8l221.3-376c12.1-21.3-3.2-48-27.7-48z'
);

export const MoreIcon = createPathIcon(
  '64 64 896 896',
  'M300 462c-27.6 0-50 22.4-50 50s22.4 50 50 50 50-22.4 50-50-22.4-50-50-50zm212 0c-27.6 0-50 22.4-50 50s22.4 50 50 50 50-22.4 50-50-22.4-50-50-50zm212 0c-27.6 0-50 22.4-50 50s22.4 50 50 50 50-22.4 50-50-22.4-50-50-50z'
);

export const SearchIcon: FunctionalComponent<STableIconProps> = (props) => {
  const size = props.size ?? '1em';
  return h(
    'svg',
    {
      class: ['s-table-icon', props.className],
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.25',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    [h('circle', { cx: '10.6', cy: '10.6', r: '6.6' }), h('path', { d: 'm15.5 15.5 5 5' })]
  );
};
SearchIcon.props = ['size', 'className'];

export const DragHandleIcon: FunctionalComponent<STableIconProps> = (props) => {
  const size = props.size ?? 14;
  return h(
    'svg',
    {
      class: ['s-table-icon', props.className],
      viewBox: '0 0 16 16',
      width: size,
      height: size,
      fill: 'currentColor',
      style: 'display: block',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    [4, 8, 12].flatMap((cy) => [
      h('circle', { cx: '5', cy: String(cy), r: '1.2' }),
      h('circle', { cx: '11', cy: String(cy), r: '1.2' }),
    ])
  );
};
DragHandleIcon.props = ['size', 'className'];

export interface DoubleArrowIconProps extends STableIconProps {
  direction?: 'left' | 'right';
}

export const DoubleArrowIcon: FunctionalComponent<DoubleArrowIconProps> = (props) => {
  const size = props.size ?? 18;
  const isLeft = (props.direction ?? 'left') === 'left';
  return h(
    'svg',
    {
      class: ['s-table-icon', 's-table-double-arrow-icon', props.className],
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    isLeft
      ? [h('path', { d: 'M11 4 4 12l7 8' }), h('path', { d: 'M20 4l-7 8 7 8' })]
      : [h('path', { d: 'M13 4l7 8-7 8' }), h('path', { d: 'M4 4l7 8-7 8' })]
  );
};
DoubleArrowIcon.props = ['direction', 'size', 'className'];

export interface TreeExpandIconProps extends STableIconProps {
  expanded?: boolean;
}

export const TreeExpandIcon: FunctionalComponent<TreeExpandIconProps> = (props) => {
  const size = props.size ?? 12;
  const children = props.expanded
    ? [h('path', { class: 's-table-tree-expand-icon-horizontal', d: 'M1.5 6h9' })]
    : [
        h('path', { class: 's-table-tree-expand-icon-vertical', d: 'M6 1.5v9' }),
        h('path', { class: 's-table-tree-expand-icon-horizontal', d: 'M1.5 6h9' }),
      ];
  return h(
    'svg',
    {
      class: ['s-table-icon', 's-table-tree-expand-icon', props.className],
      viewBox: '0 0 12 12',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    children
  );
};
TreeExpandIcon.props = ['expanded', 'size', 'className'];
