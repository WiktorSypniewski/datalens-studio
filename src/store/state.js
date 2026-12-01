import { profileDataset } from '../data/profiler.js';
import { SAMPLE_DATASETS } from '../data/samples.js';

/**
 * Unidirectional reactive store with undo history, filtering, sorting, and derived profiles.
 */

function matchesRule(row, rule) {
  const val = row[rule.column];
  const isEmpty = val === null || val === undefined || val === '';

  switch (rule.operator) {
    case 'is_empty':
      return isEmpty;
    case 'not_empty':
      return !isEmpty;
    case 'equals':
      if (isEmpty) return false;
      return String(val).toLowerCase() === String(rule.value).trim().toLowerCase();
    case 'not_equals':
      if (isEmpty) return true;
      return String(val).toLowerCase() !== String(rule.value).trim().toLowerCase();
    case 'contains':
      if (isEmpty) return false;
      return String(val).toLowerCase().includes(String(rule.value).trim().toLowerCase());
    case 'gt': {
      const target = Number(rule.value);
      return typeof val === 'number' && Number.isFinite(target) && val > target;
    }
    case 'gte': {
      const target = Number(rule.value);
      return typeof val === 'number' && Number.isFinite(target) && val >= target;
    }
    case 'lt': {
      const target = Number(rule.value);
      return typeof val === 'number' && Number.isFinite(target) && val < target;
    }
    case 'lte': {
      const target = Number(rule.value);
      return typeof val === 'number' && Number.isFinite(target) && val <= target;
    }
    default:
      return true;
  }
}

export function createStore() {
  const listeners = new Set();
  const initialSample = SAMPLE_DATASETS.saas;

  const state = {
    datasetId: initialSample.id,
    datasetName: initialSample.name,
    sourceLabel: 'Sample',
    columns: [...initialSample.columns],
    originalRows: initialSample.rows.map((r) => ({ ...r })),
    rows: initialSample.rows.map((r) => ({ ...r })),
    undoStack: [],

    activeTab: 'overview',
    focusedColumn: null,

    searchQuery: '',
    filters: [],
    filtersOpen: false,

    sortCol: null,
    sortDir: 'asc',

    page: 1,
    pageSize: 25,

    chart: { ...initialSample.defaultChart },
    theme: localStorage.getItem('datalens_theme') || 'light',
  };

  let derivedCache = null;

  function pickDefaultChart(profile, preferred = null) {
    const cols = profile.columns;
    const catCol = cols.find((c) => c.type === 'categorical' || c.type === 'boolean') || cols[0];
    const numCols = cols.filter((c) => c.type === 'number');
    const dateCol = cols.find((c) => c.type === 'date');

    if (preferred && profile.byName.has(preferred.x) && (!preferred.y || profile.byName.has(preferred.y))) {
      return { ...preferred };
    }

    if (catCol && numCols.length > 0) {
      return { type: 'bar', x: catCol.name, y: numCols[0].name, agg: 'sum' };
    }
    if (dateCol && numCols.length > 0) {
      return { type: 'timeseries', x: dateCol.name, y: numCols[0].name, agg: 'sum' };
    }
    if (numCols.length >= 2) {
      return { type: 'scatter', x: numCols[0].name, y: numCols[1].name, agg: 'avg' };
    }
    if (numCols.length === 1) {
      return { type: 'histogram', x: numCols[0].name, y: numCols[0].name, agg: 'count' };
    }
    return { type: 'bar', x: cols[0]?.name || '', y: '', agg: 'count' };
  }

  function invalidateAndNotify() {
    derivedCache = null;
    for (const fn of listeners) fn(state, getDerived());
  }

  function getDerived() {
    if (derivedCache) return derivedCache;

    const query = state.searchQuery.trim().toLowerCase();
    const activeRules = state.filters.filter((f) => {
      if (!f.column) return false;
      if (f.operator === 'is_empty' || f.operator === 'not_empty') return true;
      return String(f.value ?? '').trim() !== '';
    });

    let filtered = state.rows;
    if (query) {
      filtered = filtered.filter((row) =>
        state.columns.some((col) => {
          const v = row[col];
          return v !== null && v !== undefined && String(v).toLowerCase().includes(query);
        })
      );
    }
    if (activeRules.length > 0) {
      filtered = filtered.filter((row) => activeRules.every((rule) => matchesRule(row, rule)));
    }

    if (state.sortCol && state.columns.includes(state.sortCol)) {
      const col = state.sortCol;
      const mult = state.sortDir === 'asc' ? 1 : -1;
      filtered = [...filtered].sort((a, b) => {
        const av = a[col];
        const bv = b[col];
        const aNull = av === null || av === undefined || av === '';
        const bNull = bv === null || bv === undefined || bv === '';
        if (aNull && bNull) return 0;
        if (aNull) return 1;
        if (bNull) return -1;
        if (typeof av === 'number' && typeof bv === 'number') {
          return (av - bv) * mult;
        }
        return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * mult;
      });
    }

    const fullProfile = profileDataset(state.columns, state.rows);
    const filteredProfile = filtered.length === state.rows.length
      ? fullProfile
      : profileDataset(state.columns, filtered);

    derivedCache = {
      filteredRows: filtered,
      activeFilterCount: activeRules.length,
      fullProfile,
      filteredProfile,
    };
    return derivedCache;
  }

  return {
    getState: () => state,
    getDerived,

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    loadDataset({ id, name, sourceLabel, columns, rows, defaultChart = null }) {
      state.datasetId = id;
      state.datasetName = name;
      state.sourceLabel = sourceLabel;
      state.columns = [...columns];
      state.originalRows = rows.map((r) => ({ ...r }));
      state.rows = rows.map((r) => ({ ...r }));
      state.undoStack = [];
      state.searchQuery = '';
      state.filters = [];
      state.sortCol = null;
      state.sortDir = 'asc';
      state.page = 1;
      state.focusedColumn = null;

      const tempProfile = profileDataset(state.columns, state.rows);
      state.chart = pickDefaultChart(tempProfile, defaultChart);
      invalidateAndNotify();
    },

    applyCleanedRows(nextRows) {
      state.undoStack.push(state.rows.map((r) => ({ ...r })));
      if (state.undoStack.length > 15) state.undoStack.shift();
      state.rows = nextRows;
      state.page = 1;
      invalidateAndNotify();
    },

    undo() {
      if (state.undoStack.length === 0) return false;
      state.rows = state.undoStack.pop();
      state.page = 1;
      invalidateAndNotify();
      return true;
    },

    resetDataset() {
      state.undoStack.push(state.rows.map((r) => ({ ...r })));
      state.rows = state.originalRows.map((r) => ({ ...r }));
      state.page = 1;
      invalidateAndNotify();
    },

    setTab(tab, focusedColumn = null) {
      state.activeTab = tab;
      state.focusedColumn = focusedColumn;
      invalidateAndNotify();
    },

    setSearch(query) {
      state.searchQuery = query;
      state.page = 1;
      invalidateAndNotify();
    },

    toggleFiltersPanel() {
      state.filtersOpen = !state.filtersOpen;
      if (state.filtersOpen && state.filters.length === 0 && state.columns.length > 0) {
        state.filters.push({
          id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
          column: state.columns[0],
          operator: 'contains',
          value: '',
        });
      }
      invalidateAndNotify();
    },

    addFilter() {
      state.filters.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        column: state.columns[0] || '',
        operator: 'contains',
        value: '',
      });
      state.filtersOpen = true;
      invalidateAndNotify();
    },

    updateFilter(id, patch) {
      const rule = state.filters.find((f) => f.id === id);
      if (rule) {
        Object.assign(rule, patch);
        state.page = 1;
        invalidateAndNotify();
      }
    },

    removeFilter(id) {
      state.filters = state.filters.filter((f) => f.id !== id);
      state.page = 1;
      invalidateAndNotify();
    },

    clearFilters() {
      state.filters = [];
      state.searchQuery = '';
      state.page = 1;
      invalidateAndNotify();
    },

    toggleSort(col) {
      if (state.sortCol === col) {
        if (state.sortDir === 'asc') state.sortDir = 'desc';
        else {
          state.sortCol = null;
          state.sortDir = 'asc';
        }
      } else {
        state.sortCol = col;
        state.sortDir = 'asc';
      }
      state.page = 1;
      invalidateAndNotify();
    },

    setPage(page) {
      state.page = Math.max(1, page);
      invalidateAndNotify();
    },

    setPageSize(size) {
      state.pageSize = size;
      state.page = 1;
      invalidateAndNotify();
    },

    updateChart(patch) {
      state.chart = { ...state.chart, ...patch };
      invalidateAndNotify();
    },

    toggleTheme() {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('datalens_theme', state.theme);
      invalidateAndNotify();
    },
  };
}
