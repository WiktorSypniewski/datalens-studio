import { formatBytes, formatNumber } from '../data/profiler.js';

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderKpiBar(container, state, derived) {
  const { fullProfile, filteredProfile, filteredRows } = derived;
  const isFiltered = filteredRows.length !== state.rows.length;

  const numCols = fullProfile.columns.filter((c) => c.type === 'number').length;
  const catCols = fullProfile.columns.filter((c) => c.type === 'categorical' || c.type === 'boolean').length;
  const dateCols = fullProfile.columns.filter((c) => c.type === 'date').length;

  const scoreTone = filteredProfile.qualityScore >= 90
    ? 'badge-success'
    : filteredProfile.qualityScore >= 75
      ? 'badge-warning'
      : 'badge-danger';

  container.innerHTML = `
    <article class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">Active Rows</span>
        ${isFiltered ? '<span class="badge badge-accent">Filtered</span>' : '<span class="badge badge-neutral">100%</span>'}
      </div>
      <div class="kpi-value mono">${formatNumber(filteredRows.length, 0)}</div>
      <div class="kpi-sub">
        <span>of ${formatNumber(state.rows.length, 0)} total &middot; ${formatBytes(filteredProfile.estBytes)}</span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">Columns</span>
        <span class="badge badge-info">Schema</span>
      </div>
      <div class="kpi-value mono">${fullProfile.colCount}</div>
      <div class="kpi-sub">
        <span>${numCols} num &middot; ${catCols} cat${dateCols ? ` &middot; ${dateCols} date` : ''}</span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">Completeness</span>
        <span class="badge ${filteredProfile.totalMissing === 0 ? 'badge-success' : 'badge-warning'}">
          ${filteredProfile.totalMissing === 0 ? 'Clean' : `${filteredProfile.totalMissing} ${filteredProfile.totalMissing === 1 ? 'null' : 'nulls'}`}
        </span>
      </div>
      <div class="kpi-value mono">${filteredProfile.completeness.toFixed(1)}%</div>
      <div class="kpi-sub">
        <span>${formatNumber(filteredProfile.totalCells - filteredProfile.totalMissing, 0)} populated cells</span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">Anomalies</span>
        <span class="badge ${filteredProfile.totalOutliers > 0 ? 'badge-warning' : 'badge-neutral'}">IQR 1.5x</span>
      </div>
      <div class="kpi-value mono">${filteredProfile.totalOutliers + filteredProfile.duplicateRows}</div>
      <div class="kpi-sub">
        <span>${filteredProfile.totalOutliers} outliers &middot; ${filteredProfile.duplicateRows} duplicates</span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-top">
        <span class="kpi-label">Health Score</span>
        <span class="badge ${scoreTone}">${filteredProfile.qualityScore >= 90 ? 'Healthy' : filteredProfile.qualityScore >= 75 ? 'Fair' : 'Needs Clean'}</span>
      </div>
      <div class="kpi-value mono">${filteredProfile.qualityScore}<span style="font-size:14px;color:var(--text-muted);font-weight:500;">/100</span></div>
      <div class="kpi-sub">
        <span>Automated quality audit</span>
      </div>
    </article>
  `;
}

export function renderQualityAudit(scoreBadge, bodyEl, schemaListEl, profile, onSelectColumn) {
  const tone = profile.qualityScore >= 90 ? 'badge-success' : profile.qualityScore >= 75 ? 'badge-warning' : 'badge-danger';
  scoreBadge.className = `badge ${tone}`;
  scoreBadge.textContent = `${profile.qualityScore}%`;

  const missingCols = profile.columns.filter((c) => c.missing > 0);
  const outlierCols = profile.columns.filter((c) => c.outlierCount > 0);

  const items = [];

  if (profile.duplicateRows > 0) {
    items.push({
      title: `${profile.duplicateRows} Duplicate ${profile.duplicateRows === 1 ? 'Row' : 'Rows'} Detected`,
      desc: 'Exact full-row duplicates found. Use Clean Data → Remove duplicate rows.',
      badge: 'Warning',
      tone: 'badge-warning',
    });
  } else {
    items.push({
      title: 'Zero Duplicate Rows',
      desc: 'Every record has a unique row signature across all columns.',
      badge: 'Pass',
      tone: 'badge-success',
    });
  }

  if (missingCols.length > 0) {
    const names = missingCols.slice(0, 3).map((c) => c.name).join(', ');
    items.push({
      title: `${profile.totalMissing} Missing Cells (${profile.missingPct.toFixed(2)}%)`,
      desc: `Affected columns: ${names}${missingCols.length > 3 ? ` +${missingCols.length - 3} more` : ''}.`,
      badge: 'Actionable',
      tone: 'badge-warning',
    });
  } else {
    items.push({
      title: '100% Populated Matrix',
      desc: 'No null, empty, or N/A cells detected in the active slice.',
      badge: 'Pass',
      tone: 'badge-success',
    });
  }

  if (outlierCols.length > 0) {
    const names = outlierCols.slice(0, 3).map((c) => `${c.name} (${c.outlierCount})`).join(', ');
    items.push({
      title: `${profile.totalOutliers} Statistical Outliers (IQR)`,
      desc: `Highlighted in amber in Data Grid: ${names}.`,
      badge: 'Info',
      tone: 'badge-info',
    });
  } else {
    items.push({
      title: 'No Extreme Numeric Outliers',
      desc: 'All numeric columns fall within 1.5x interquartile fences.',
      badge: 'Pass',
      tone: 'badge-success',
    });
  }

  bodyEl.innerHTML = items
    .map(
      (item) => `
      <div class="audit-item">
        <div>
          <div class="audit-title">${esc(item.title)}</div>
          <div class="audit-desc">${esc(item.desc)}</div>
        </div>
        <span class="badge ${item.tone}">${esc(item.badge)}</span>
      </div>
    `
    )
    .join('');

  schemaListEl.innerHTML = profile.columns
    .map(
      (col) => `
      <button class="schema-row" data-col="${esc(col.name)}" type="button">
        <span class="th-inner" style="min-width:0;">
          <span class="type-dot type-${col.type}"></span>
          <span class="schema-col-name">${esc(col.name)}</span>
        </span>
        <span class="schema-meta">
          <span class="badge badge-neutral">${col.type}</span>
          ${col.missing > 0 ? `<span class="badge badge-danger">${col.missing} ${col.missing === 1 ? 'null' : 'nulls'}</span>` : ''}
        </span>
      </button>
    `
    )
    .join('');

  schemaListEl.querySelectorAll('.schema-row').forEach((btn) => {
    btn.addEventListener('click', () => onSelectColumn(btn.dataset.col));
  });
}
