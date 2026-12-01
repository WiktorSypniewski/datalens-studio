import { formatCompact, formatNumber } from '../data/profiler.js';

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMiniHistogram(bins) {
  if (!bins || bins.length === 0) return '';
  const max = Math.max(...bins.map((b) => b.count), 1);
  const w = 260;
  const h = 58;
  const barW = Math.max(4, w / bins.length - 3);

  const rects = bins
    .map((b, i) => {
      const bh = b.count > 0 ? Math.max(3, (b.count / max) * (h - 6)) : 1;
      const x = i * (w / bins.length) + 1.5;
      const y = h - bh;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="var(--chart-1)" opacity="0.85"><title>${esc(b.label)}: ${b.count} rows</title></rect>`;
    })
    .join('');

  return `
    <div>
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:58px;display:block;" aria-hidden="true">${rects}</svg>
      <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted);margin-top:3px;" class="mono">
        <span>${esc(formatCompact(bins[0].start))}</span>
        <span>${esc(formatCompact(bins[bins.length - 1].end))}</span>
      </div>
    </div>
  `;
}

export function renderProfilerView(container, profile, focusedColumn) {
  if (profile.columns.length === 0) {
    container.innerHTML = '<div class="empty-state">No columns available to profile.</div>';
    return;
  }

  container.innerHTML = profile.columns
    .map((col) => {
      const isFocused = focusedColumn === col.name;
      const missingBadge = col.missing > 0
        ? `<span class="badge badge-danger">${col.missing} ${col.missing === 1 ? 'null' : 'nulls'} (${col.missingPct.toFixed(1)}%)</span>`
        : '<span class="badge badge-success">0 nulls</span>';

      let bodyVisual = '';
      let statsBlock = '';

      if (col.type === 'number' && col.stats) {
        bodyVisual = renderMiniHistogram(col.histogram);
        statsBlock = `
          <div class="profiler-stats">
            <div class="stat-pair"><span class="stat-k">Mean</span><span class="stat-v">${formatNumber(col.stats.mean)}</span></div>
            <div class="stat-pair"><span class="stat-k">Median</span><span class="stat-v">${formatNumber(col.stats.median)}</span></div>
            <div class="stat-pair"><span class="stat-k">Min</span><span class="stat-v">${formatNumber(col.stats.min)}</span></div>
            <div class="stat-pair"><span class="stat-k">Max</span><span class="stat-v">${formatNumber(col.stats.max)}</span></div>
            <div class="stat-pair"><span class="stat-k">Std Dev</span><span class="stat-v">${formatNumber(col.stats.stdDev)}</span></div>
            <div class="stat-pair"><span class="stat-k">Outliers</span><span class="stat-v">${col.outlierCount}</span></div>
          </div>
        `;
      } else {
        const bars = col.topValues
          .slice(0, 4)
          .map(
            (tv) => `
            <div class="mini-bar-row">
              <div class="mini-bar-labels">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:72%;" title="${esc(tv.value)}">${esc(tv.value)}</span>
                <span class="mono">${tv.count} (${tv.pct.toFixed(0)}%)</span>
              </div>
              <div class="mini-bar-track">
                <div class="mini-bar-fill" style="width:${Math.max(3, tv.pct).toFixed(1)}%;"></div>
              </div>
            </div>
          `
          )
          .join('');
        bodyVisual = `<div class="mini-bars">${bars || '<span style="font-size:12px;color:var(--text-muted);">No values</span>'}</div>`;

        statsBlock = `
          <div class="profiler-stats">
            <div class="stat-pair"><span class="stat-k">Unique</span><span class="stat-v">${col.unique}</span></div>
            <div class="stat-pair"><span class="stat-k">Valid</span><span class="stat-v">${col.count}</span></div>
            ${
              col.type === 'date' && col.stats
                ? `
                  <div class="stat-pair"><span class="stat-k">Earliest</span><span class="stat-v">${esc(String(col.stats.min).slice(0, 10))}</span></div>
                  <div class="stat-pair"><span class="stat-k">Latest</span><span class="stat-v">${esc(String(col.stats.max).slice(0, 10))}</span></div>
                `
                : `
                  <div class="stat-pair"><span class="stat-k">Mode</span><span class="stat-v" style="max-width:95px;overflow:hidden;text-overflow:ellipsis;">${esc(col.topValues[0]?.value ?? '—')}</span></div>
                  <div class="stat-pair"><span class="stat-k">Cardinality</span><span class="stat-v">${col.count ? ((col.unique / col.count) * 100).toFixed(0) : 0}%</span></div>
                `
            }
          </div>
        `;
      }

      return `
        <article class="profiler-card ${isFocused ? 'focused' : ''}" data-profiler-col="${esc(col.name)}">
          <div class="profiler-head">
            <div class="th-inner">
              <span class="type-dot type-${col.type}"></span>
              <span class="profiler-name">${esc(col.name)}</span>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
              <span class="badge badge-neutral">${col.type}</span>
              ${missingBadge}
            </div>
          </div>
          ${bodyVisual}
          ${statsBlock}
        </article>
      `;
    })
    .join('');

  if (focusedColumn) {
    const target = container.querySelector(`[data-profiler-col="${CSS.escape(focusedColumn)}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}
