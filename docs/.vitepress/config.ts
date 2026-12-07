import { defineConfig } from 'vitepress';
import { groupIconMdPlugin, groupIconVitePlugin } from 'vitepress-plugin-group-icons';
import { demoMarkdownPlugin } from './demoMarkdownPlugin';

const docsSidebar = [
  {
    text: '开始使用',
    collapsed: false,
    items: [
      { text: '介绍', link: '/guide/' },
      { text: '快速开始', link: '/guide/getting-started' },
      { text: '能力总览', link: '/components/s-table' },
    ],
  },
  {
    text: '基础与列能力',
    collapsed: false,
    items: [
      { text: '基础用法', link: '/components/s-table/basic' },
      { text: '列与单元格', link: '/components/s-table/columns' },
      { text: '分页与序号', link: '/components/s-table/pagination' },
      { text: '样式与主题', link: '/components/s-table/css' },
    ],
  },
  {
    text: '数据处理与大数据',
    collapsed: false,
    items: [
      { text: '排序、过滤与搜索', link: '/components/s-table/sorting-filtering' },
      { text: '行选择', link: '/components/s-table/selection' },
      { text: '展开行', link: '/components/s-table/expandable' },
      { text: '树形数据', link: '/components/s-table/tree' },
      { text: '服务端数据', link: '/components/s-table/server-side' },
      { text: '虚拟滚动', link: '/components/s-table/virtual' },
    ],
  },
  {
    text: '工作台与高级交互',
    collapsed: false,
    items: [
      { text: '单元格与整行编辑', link: '/components/s-table/editing' },
      { text: '框选与交互事件', link: '/components/s-table/interactions' },
      { text: '行列拖拽', link: '/components/s-table/drag' },
      { text: '右键菜单', link: '/components/s-table/context-menu' },
      { text: '导入与导出', link: '/components/s-table/export' },
    ],
  },
  {
    text: 'API 与工程实践',
    collapsed: false,
    items: [
      { text: '完整 API', link: '/components/s-table/api' },
      { text: '插槽手册', link: '/components/s-table/slots' },
      { text: '事件合同', link: '/components/s-table/events' },
      { text: 'TypeScript 类型', link: '/components/s-table/types' },
      { text: '最佳实践与性能', link: '/components/s-table/best-practices' },
      { text: 'SurelyVue 迁移', link: '/components/s-table/surelyvue-compat' },
      { text: '常见问题', link: '/components/s-table/faq' },
    ],
  },
];

export default defineConfig({
  lang: 'zh-CN',
  title: 'STable',
  description: '面向 Vue 3 + TypeScript 的高性能企业级数据表格组件',
  cleanUrls: true,
  lastUpdated: true,
  markdown: {
    config(md) {
      md.use(demoMarkdownPlugin);
      md.use(groupIconMdPlugin);
    },
  },
  vite: {
    plugins: [groupIconVitePlugin()],
  },
  themeConfig: {
    logo: '/logo.svg',
    nav: [
      {
        text: '指南',
        link: '/guide/',
        activeMatch: '^/(guide/|components/s-table($|/(best-practices|surelyvue-compat|faq)$))',
      },
      {
        text: '功能示例',
        link: '/components/s-table/basic',
        activeMatch:
          '^/components/s-table/(basic|columns|pagination|sorting-filtering|selection|expandable|tree|server-side|virtual|editing|interactions|drag|context-menu|export)$',
      },
      {
        text: 'API 参考',
        link: '/components/s-table/api',
        activeMatch: '^/components/s-table/(api|slots|events|types)$',
      },
      {
        text: '主题与样式',
        link: '/components/s-table/css',
        activeMatch: '^/components/s-table/css$',
      },
    ],
    sidebar: {
      '/guide/': docsSidebar,
      '/components/': docsSidebar,
    },
    outline: {
      level: [2, 3],
      label: '本页目录',
    },
    docFooter: {
      prev: '上一篇',
      next: '下一篇',
    },
    lastUpdated: {
      text: '最后更新',
    },
    returnToTopLabel: '返回顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    footer: {
      message: '基于 Vue 3、TypeScript、TanStack Table 与 TanStack Virtual 构建',
      copyright: 'Copyright © 2026 STable',
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档',
          },
          modal: {
            noResultsText: '未找到相关内容',
            resetButtonTitle: '清空搜索条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },
  },
});
