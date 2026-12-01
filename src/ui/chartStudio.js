import {
  renderBarChart,
  renderHistogramChart,
  renderScatterChart,
  renderTimeSeriesChart,
} from '../charts/svgCharts.js';

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderChartStudio({
  controlsEl,
  canvasEl,
  tooltipEl,
  insightEl,
  subtitleEl,
  state,
  derived,
  onChartChange,
}) {
  const { filteredRows, filteredProfile } = derived;
  const allCols = filteredProfile.columns;
  const numCols = allCols.filter((c) => c.type === 'number');
  const dateCols = allCols.filter((c) => c.type === 'date');
  const chart = { ...state.chart };

  // Ensure chosen columns still exist in current dataset
  if (!filteredProfile.byName.has(chart.x)) {
    chart.x = allCols[0]?.name || '';
  }
  if (chart.y && !filteredProfile.byName.has(chart.y)) {
    chart.y = numCols[0]?.name || '';
  }

  // Type-specific column fallbacks
  if (chart.type === 'histogram' && !numCols.some((c) => c.name === chart.x) && numCols.length > 0) {
    chart.x = numCols[0].name;
  }
  if (chart.type === 'scatter' && numCols.length >= 2) {
    if (!numCols.some((c) => c.name === chart.x)) chart.x = numCols[0].name;
    if (!numCols.some((c) => c.name === chart.y)) chart.y = numCols[1].name;
  }
  if (chart.type === 'timeseries' && dateCols.length > 0 && !dateCols.some((c) => c.name === chart.x)) {
    chart.x = dateCols[0].name;
  }

  const xOptionsPool = chart.type === 'histogram' || chart.type === 'scatter'
    ? (numCols.length ? numCols : allCols)
    : chart.type === 'timeseries' && dateCols.length
      ? dateCols
      : allCols;

  const showY = chart.type !== 'histogram';
  const showAgg = chart.type === 'bar' || chart.type === 'timeseries';

  controlsEl.innerHTML = `
    <div class="control-group">
      <label class="control-label" for="chartTypeSelect">Chart</label>
      <select id="chartTypeSelect" class="select-control select-xs">
        <option value="bar" ${chart.type === 'bar' ? 'selected' : ''}>Bar Chart</option>
        <option value="histogram" ${chart.type === 'histogram' ? 'selected' : ''}>Distribution Histogram</option>
        <option value="scatter" ${chart.type === 'scatter' ? 'selected' : ''}>Scatter &amp; Correlation</option>
        <option value="timeseries" ${chart.type === 'timeseries' ? 'selected' : ''}>Time Series</option>
      </select>
    </div>

    <div class="control-group">
      <label class="control-label" for="chartXSelect">${chart.type === 'histogram' ? 'Metric' : 'X Axis'}</label>
      <select id="chartXSelect" class="select-control select-xs">
        ${xOptionsPool.map((c) => `<option value="${esc(c.name)}" ${c.name === chart.x ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
    </div>

    ${
      showY
        ? `
          <div class="control-group">
            <label class="control-label" for="chartYSelect">Y Metric</label>
            <select id="chartYSelect" class="select-control select-xs">
              ${
                chart.type === 'bar' || chart.type === 'timeseries'
                  ? `<option value="" ${!chart.y ? 'selected' : ''}>(Row Count)</option>`
                  : ''
              }
              ${numCols.map((c) => `<option value="${esc(c.name)}" ${c.name === chart.y ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
        `
        : ''
    }

    ${
      showAgg
        ? `
          <div class="control-group">
            <label class="control-label" for="chartAggSelect">Agg</label>
            <select id="chartAggSelect" class="select-control select-xs">
              <option value="sum" ${chart.agg === 'sum' ? 'selected' : ''}>Sum</option>
              <option value="avg" ${chart.agg === 'avg' ? 'selected' : ''}>Average</option>
              <option value="count" ${chart.agg === 'count' ? 'selected' : ''}>Count</option>
              <option value="max" ${chart.agg === 'max' ? 'selected' : ''}>Max</option>
              <option value="min" ${chart.agg === 'min' ? 'selected' : ''}>Min</option>
            </select>
          </div>
        `
        : ''
    }
  `;

  controlsEl.querySelector('#chartTypeSelect')?.addEventListener('change', (e) => {
    const nextType = e.target.value;
    const patch = { type: nextType };
    if (nextType === 'scatter' && numCols.length >= 2) {
      patch.x = numCols[0].name;
      patch.y = numCols[1].name;
    } else if (nextType === 'histogram' && numCols.length >= 1) {
      patch.x = numCols[0].name;
    } else if (nextType === 'timeseries' && dateCols.length >= 1) {
      patch.x = dateCols[0].name;
      if (!chart.y && numCols.length) patch.y = numCols[0].name;
    } else if (nextType === 'bar') {
      const cat = allCols.find((c) => c.type === 'categorical' || c.type === 'boolean') || allCols[0];
      if (cat) patch.x = cat.name;
      if (!chart.y && numCols.length) patch.y = numCols[0].name;
    }
    onChartChange(patch);
  });

  controlsEl.querySelector('#chartXSelect')?.addEventListener('change', (e) => {
    onChartChange({ x: e.target.value });
  });
  controlsEl.querySelector('#chartYSelect')?.addEventListener('change', (e) => {
    onChartChange({ y: e.target.value });
  });
  controlsEl.querySelector('#chartAggSelect')?.addEventListener('change', (e) => {
    onChartChange({ agg: e.target.value });
  });

  let rendered = { svg: '', insight: '' };
  if (chart.type === 'bar') {
    subtitleEl.textContent = `${chart.agg.toUpperCase()}(${chart.y || 'rows'}) grouped by ${chart.x}`;
    rendered = renderBarChart(filteredRows, chart.x, chart.y, chart.agg);
  } else if (chart.type === 'histogram') {
    subtitleEl.textContent = `Binned frequency distribution of ${chart.x}`;
    rendered = renderHistogramChart(filteredRows, chart.x);
  } else if (chart.type === 'scatter') {
    subtitleEl.textContent = `${chart.y} vs ${chart.x} with OLS regression trendline`;
    rendered = renderScatterChart(filteredRows, chart.x, chart.y);
  } else if (chart.type === 'timeseries') {
    subtitleEl.textContent = `${chart.agg.toUpperCase()}(${chart.y || 'rows'}) over ${chart.x}`;
    rendered = renderTimeSeriesChart(filteredRows, chart.x, chart.y, chart.agg);
  }

  canvasEl.innerHTML = rendered.svg || `<div class="empty-state">${rendered.insight}</div>`;
  insightEl.innerHTML = `<span>${rendered.insight}</span><span class="mono" style="color:var(--text-muted);">${filteredRows.length} rows plotted</span>`;

  // Wire hover tooltip on SVG elements with data-tip-title
  const wrapRect = () => canvasEl.parentElement.getBoundingClientRect();
  canvasEl.querySelectorAll('[data-tip-title]').forEach((node) => {
    node.addEventListener('mouseenter', (e) => {
      tooltipEl.innerHTML = `<strong>${esc(node.dataset.tipTitle)}</strong><span>${esc(node.dataset.tipBody)}</span>`;
      tooltipEl.classList.remove('hidden');
      const rect = wrapRect();
      tooltipEl.style.left = `${Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left + 12))}px`;
      tooltipEl.style.top = `${Math.max(8, e.clientY - rect.top - 48)}px`;
    });
    node.addEventListener('mousemove', (e) => {
      const rect = wrapRect();
      tooltipEl.style.left = `${Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left + 12))}px`;
      tooltipEl.style.top = `${Math.max(8, e.clientY - rect.top - 48)}px`;
    });
    node.addEventListener('mouseleave', () => {
      tooltipEl.classList.add('hidden');
    });
  });
}

export function downloadChartSvg(canvasEl, filename = 'datalens-chart.svg') {
  const svg = canvasEl.querySelector('svg');
  if (!svg) return false;

  const clone = svg.cloneNode(true);
  const computed = getComputedStyle(document.documentElement);
  // Inline key CSS variables so exported SVG renders cleanly outside the app
  let markup = new XMLSerializer().serializeToString(clone);
  const vars = [
    '--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6',
    '--chart-grid', '--chart-axis', '--text-secondary', '--text-muted', '--danger', '--bg-surface', '--font-mono',
  ];
  for (const v of vars) {
    const resolved = computed.getPropertyValue(v).trim();
    if (resolved) {
      markup = markup.replaceAll(`var(${v})`, resolved);
    }
  }

  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}
