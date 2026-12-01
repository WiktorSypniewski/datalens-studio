import { createStore } from './store/state.js';
import { SAMPLE_DATASETS } from './data/samples.js';
import { serializeCsv, serializeJson } from './data/parser.js';
import {
  deduplicateRows,
  imputeCategoricalMode,
  imputeNumericMedian,
  trimWhitespace,
} from './data/cleaner.js';
import { renderKpiBar, renderQualityAudit } from './ui/kpiBar.js';
import { renderDataTable } from './ui/tableView.js';
import { renderProfilerView } from './ui/profilerView.js';
import { renderFilterBar } from './ui/filterBar.js';
import { downloadChartSvg, renderChartStudio } from './ui/chartStudio.js';
import { initImportModal } from './ui/modalImport.js';

const store = createStore();

// DOM references
const els = {
  sampleSelect: document.getElementById('sampleSelect'),
  datasetSourceBadge: document.getElementById('datasetSourceBadge'),
  btnUndo: document.getElementById('btnUndo'),
  btnImport: document.getElementById('btnImport'),
  btnExportCsv: document.getElementById('btnExportCsv'),
  btnExportJson: document.getElementById('btnExportJson'),
  btnTheme: document.getElementById('btnTheme'),
  iconSun: document.getElementById('iconSun'),
  iconMoon: document.getElementById('iconMoon'),

  kpiBar: document.getElementById('kpiBar'),
  tabBtns: document.querySelectorAll('.tab-btn'),
  panels: {
    overview: document.getElementById('panel-overview'),
    profiler: document.getElementById('panel-profiler'),
    table: document.getElementById('panel-table'),
  },

  globalSearch: document.getElementById('globalSearch'),
  btnToggleFilters: document.getElementById('btnToggleFilters'),
  filterCountBadge: document.getElementById('filterCountBadge'),
  filterPanel: document.getElementById('filterPanel'),

  btnCleanMenu: document.getElementById('btnCleanMenu'),
  cleanDropdown: document.getElementById('cleanDropdown'),
  dupCountHint: document.getElementById('dupCountHint'),
  numNullHint: document.getElementById('numNullHint'),
  catNullHint: document.getElementById('catNullHint'),

  chartControls: document.getElementById('chartControls'),
  chartCanvas: document.getElementById('chartCanvas'),
  chartTooltip: document.getElementById('chartTooltip'),
  chartInsightBar: document.getElementById('chartInsightBar'),
  chartSubtitle: document.getElementById('chartSubtitle'),
  btnDownloadSvg: document.getElementById('btnDownloadSvg'),

  qualityScoreBadge: document.getElementById('qualityScoreBadge'),
  qualityAuditBody: document.getElementById('qualityAuditBody'),
  schemaQuickList: document.getElementById('schemaQuickList'),

  overviewTableWrap: document.getElementById('overviewTableWrap'),
  overviewTableMeta: document.getElementById('overviewTableMeta'),
  btnExpandGrid: document.getElementById('btnExpandGrid'),

  profilerGrid: document.getElementById('profilerGrid'),

  fullTableWrap: document.getElementById('fullTableWrap'),
  fullTableMeta: document.getElementById('fullTableMeta'),
  pageSizeSelect: document.getElementById('pageSizeSelect'),

  toastRegion: document.getElementById('toastRegion'),
};

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  els.toastRegion.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, 2800);
}

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const isDark = theme === 'dark';
  els.iconSun.classList.toggle('hidden', !isDark);
  els.iconMoon.classList.toggle('hidden', isDark);
}

function render(state, derived) {
  applyTheme(state.theme);

  // Header controls
  els.datasetSourceBadge.textContent = state.sourceLabel;
  els.btnUndo.disabled = state.undoStack.length === 0;
  if (els.globalSearch.value !== state.searchQuery) {
    els.globalSearch.value = state.searchQuery;
  }

  // Filter badge
  if (derived.activeFilterCount > 0) {
    els.filterCountBadge.textContent = String(derived.activeFilterCount);
    els.filterCountBadge.classList.remove('hidden');
  } else {
    els.filterCountBadge.classList.add('hidden');
  }

  // Clean dropdown live counters
  const numNulls = derived.fullProfile.columns
    .filter((c) => c.type === 'number')
    .reduce((acc, c) => acc + c.missing, 0);
  const catNulls = derived.fullProfile.columns
    .filter((c) => c.type !== 'number' && c.type !== 'date')
    .reduce((acc, c) => acc + c.missing, 0);

  els.dupCountHint.textContent = String(derived.fullProfile.duplicateRows);
  els.numNullHint.textContent = String(numNulls);
  els.catNullHint.textContent = String(catNulls);

  // Tabs
  els.tabBtns.forEach((btn) => {
    const isActive = btn.dataset.tab === state.activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  Object.entries(els.panels).forEach(([tabName, panelEl]) => {
    const active = tabName === state.activeTab;
    panelEl.classList.toggle('hidden', !active);
    panelEl.classList.toggle('active', active);
  });

  // KPI Bar & Filter Builder
  renderKpiBar(els.kpiBar, state, derived);
  renderFilterBar(els.filterPanel, state, {
    onAdd: () => store.addFilter(),
    onUpdate: (id, patch) => store.updateFilter(id, patch),
    onRemove: (id) => store.removeFilter(id),
    onClear: () => {
      store.clearFilters();
      showToast('Cleared all search and filter rules.');
    },
  });

  // Render active view content
  if (state.activeTab === 'overview') {
    renderChartStudio({
      controlsEl: els.chartControls,
      canvasEl: els.chartCanvas,
      tooltipEl: els.chartTooltip,
      insightEl: els.chartInsightBar,
      subtitleEl: els.chartSubtitle,
      state,
      derived,
      onChartChange: (patch) => store.updateChart(patch),
    });

    renderQualityAudit(
      els.qualityScoreBadge,
      els.qualityAuditBody,
      els.schemaQuickList,
      derived.filteredProfile,
      (colName) => store.setTab('profiler', colName)
    );

    els.overviewTableMeta.textContent = state.sortCol
      ? `Sorted by ${state.sortCol} (${state.sortDir === 'asc' ? 'ascending' : 'descending'})`
      : 'Click any column header to sort';

    renderDataTable({
      container: els.overviewTableWrap,
      columns: state.columns,
      rows: derived.filteredRows,
      profile: derived.filteredProfile,
      sortCol: state.sortCol,
      sortDir: state.sortDir,
      searchQuery: state.searchQuery,
      page: 1,
      pageSize: 8,
      compact: true,
      onSort: (col) => store.toggleSort(col),
    });
  } else if (state.activeTab === 'profiler') {
    renderProfilerView(els.profilerGrid, derived.filteredProfile, state.focusedColumn);
  } else if (state.activeTab === 'table') {
    els.fullTableMeta.textContent = `${derived.filteredRows.length.toLocaleString('en-US')} rows × ${state.columns.length} columns`;
    renderDataTable({
      container: els.fullTableWrap,
      columns: state.columns,
      rows: derived.filteredRows,
      profile: derived.filteredProfile,
      sortCol: state.sortCol,
      sortDir: state.sortDir,
      searchQuery: state.searchQuery,
      page: state.page,
      pageSize: state.pageSize,
      compact: false,
      onSort: (col) => store.toggleSort(col),
      onPageChange: (p) => store.setPage(p),
    });
  }
}

// Event Wiring
store.subscribe(render);

const importModal = initImportModal({
  onDatasetLoaded(payload) {
    // Add custom option to switcher if not already there
    let customOpt = els.sampleSelect.querySelector('option[data-custom="true"]');
    if (!customOpt) {
      customOpt = document.createElement('option');
      customOpt.dataset.custom = 'true';
      els.sampleSelect.prepend(customOpt);
    }
    customOpt.value = payload.id;
    customOpt.textContent = `${payload.name} (${payload.rows.length} rows)`;
    els.sampleSelect.value = payload.id;

    store.loadDataset(payload);
    showToast(`Loaded "${payload.name}" (${payload.rows.length} rows, ${payload.columns.length} cols).`);
  },
});

els.sampleSelect.addEventListener('change', (e) => {
  const sample = SAMPLE_DATASETS[e.target.value];
  if (sample) {
    store.loadDataset({
      id: sample.id,
      name: sample.name,
      sourceLabel: 'Sample',
      columns: sample.columns,
      rows: sample.rows,
      defaultChart: sample.defaultChart,
    });
    showToast(`Switched to ${sample.name}.`);
  }
});

els.tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => store.setTab(btn.dataset.tab));
});

els.btnExpandGrid.addEventListener('click', () => store.setTab('table'));
els.btnImport.addEventListener('click', () => importModal.open());
els.btnTheme.addEventListener('click', () => store.toggleTheme());

els.btnUndo.addEventListener('click', () => {
  if (store.undo()) showToast('Reverted last data cleaning step.');
});

els.globalSearch.addEventListener('input', (e) => {
  store.setSearch(e.target.value);
});

els.btnToggleFilters.addEventListener('click', () => store.toggleFiltersPanel());

els.pageSizeSelect.addEventListener('change', (e) => {
  store.setPageSize(Number(e.target.value));
});

// Clean Data Dropdown
function closeCleanMenu() {
  els.cleanDropdown.classList.add('hidden');
  els.btnCleanMenu.setAttribute('aria-expanded', 'false');
}

els.btnCleanMenu.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpen = !els.cleanDropdown.classList.contains('hidden');
  els.cleanDropdown.classList.toggle('hidden', isOpen);
  els.btnCleanMenu.setAttribute('aria-expanded', String(!isOpen));
});

document.addEventListener('click', (e) => {
  if (!els.cleanDropdown.contains(e.target) && e.target !== els.btnCleanMenu) {
    closeCleanMenu();
  }
});

els.cleanDropdown.querySelectorAll('[data-clean]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.clean;
    const state = store.getState();
    const { fullProfile } = store.getDerived();
    closeCleanMenu();

    if (action === 'resetDataset') {
      store.resetDataset();
      showToast('Restored dataset to original state.');
      return;
    }

    let result;
    if (action === 'deduplicate') {
      result = deduplicateRows(state.columns, state.rows);
    } else if (action === 'imputeNumeric') {
      result = imputeNumericMedian(fullProfile, state.rows);
    } else if (action === 'imputeCategorical') {
      result = imputeCategoricalMode(fullProfile, state.rows);
    } else if (action === 'trimWhitespace') {
      result = trimWhitespace(state.columns, state.rows);
    }

    if (result) {
      if (result.changed) store.applyCleanedRows(result.rows);
      showToast(result.summary);
    }
  });
});

// Exports
els.btnExportCsv.addEventListener('click', () => {
  const state = store.getState();
  const { filteredRows } = store.getDerived();
  const csv = serializeCsv(state.columns, filteredRows);
  const slug = state.datasetName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadFile(csv, `${slug}-export.csv`, 'text/csv;charset=utf-8');
  showToast(`Exported ${filteredRows.length} rows to CSV.`);
});

els.btnExportJson.addEventListener('click', () => {
  const state = store.getState();
  const { filteredRows } = store.getDerived();
  const json = serializeJson(state.columns, filteredRows);
  const slug = state.datasetName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadFile(json, `${slug}-export.json`, 'application/json;charset=utf-8');
  showToast(`Exported ${filteredRows.length} rows to JSON.`);
});

els.btnDownloadSvg.addEventListener('click', () => {
  const state = store.getState();
  const slug = `${state.datasetName}-${state.chart.type}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (downloadChartSvg(els.chartCanvas, `${slug}.svg`)) {
    showToast('Downloaded chart as SVG.');
  }
});

// Keyboard Shortcut: Ctrl/Cmd+Z for Undo when not typing in an input
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
    if (store.undo()) {
      e.preventDefault();
      showToast('Reverted last data cleaning step.');
    }
  }
});

// Initial render
render(store.getState(), store.getDerived());
