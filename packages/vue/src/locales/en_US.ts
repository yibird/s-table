import type { STableLocale } from './types';

/**
 * English (US) language pack.
 */
const en_US: STableLocale = {
  localeName: 'en_US',
  empty: {
    title: 'No Data',
  },
  filter: {
    reset: 'Reset',
    confirm: 'OK',
  },
  search: {
    reset: 'Reset',
    confirm: 'Search',
    placeholder: 'Search...',
  },
  selection: {
    selectAll: 'Select All',
    clearAll: 'Clear All',
    selectOddRows: 'Select Odd Rows',
    selectEvenRows: 'Select Even Rows',
    selectCurrentPage: 'Select Current Page',
  },
  pagination: {
    jumpTo: 'Go to',
    page: 'Page',
    itemsPerPage: 'items/page',
  },
  select: {
    placeholder: 'Please select',
    noData: 'No data',
  },
  table: {
    sequence: 'No.',
  },
  accessibility: {
    table: 'Data table',
    filterColumn: 'Filter column',
    searchColumn: 'Search column',
    clearSearch: 'Clear search',
    contextMenu: 'Row actions',
    cellRangePopover: 'Cell range popover',
    expandTrigger: 'Expand or collapse row',
    selectionDropdown: 'Selection actions menu',
    columnMenu: 'Column menu',
    resizeColumn: 'Resize column',
    loading: 'Loading',
  },
};

export default en_US;
