import { buildHistogram, computeCorrelation, formatCompact, formatNumber } from '../data/profiler.js';

/**
 * Dependency-free interactive SVG chart renderer.
 * Supports Bar (aggregated), Distribution Histogram, Scatter + OLS Trendline, and Time Series Area.
 */

const CHART_W = 720;
const CHART_H = 300;
const PAD = { top: 24, right: 24, bottom: 48, left: 60 };
const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncateLabel(str, max = 14) {
  const s = String(str);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function aggregateValues(nums, agg) {
  if (agg === 'count') return nums.length;
  if (nums.length === 0) return 0;
  if (agg === 'sum') return nums.reduce((a, b) => a + b, 0);
  if (agg === 'avg') return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (agg === 'min') return Math.min(...nums);
  if (agg === 'max') return Math.max(...nums);
  return nums.length;
}

function renderGridAndYAxis(maxVal, minVal = 0) {
  const innerH = CHART_H - PAD.top - PAD.bottom;
  const ticks = 4;
  const span = maxVal - minVal || 1;
  let markup = '';

  for (let i = 0; i <= ticks; i += 1) {
    const ratio = i / ticks;
    const val = minVal + span * (1 - ratio);
    const y = PAD.top + innerH * ratio;
    markup += `
      <line x1="${PAD.left}" y1="${y.toFixed(1)}" x2="${CHART_W - PAD.right}" y2="${y.toFixed(1)}"
            stroke="var(--chart-grid)" stroke-width="1" ${i === ticks ? '' : 'stroke-dasharray="3 3"'} />
      <text x="${PAD.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end"
            fill="var(--chart-axis)" font-size="11" font-family="var(--font-mono)">${esc(formatCompact(val))}</text>
    `;
  }
  return markup;
}

export function renderBarChart(rows, xCol, yCol, agg = 'sum') {
  const groups = new Map();
  for (const row of rows) {
    const rawKey = row[xCol];
    const key = rawKey === null || rawKey === undefined || rawKey === '' ? '(Missing)' : String(rawKey);
    if (!groups.has(key)) groups.set(key, []);
    if (agg === 'count' || !yCol) {
      groups.get(key).push(1);
    } else if (typeof row[yCol] === 'number' && Number.isFinite(row[yCol])) {
      groups.get(key).push(row[yCol]);
    }
  }

  let series = Array.from(groups.entries()).map(([label, vals]) => ({
    label,
    value: agg === 'count' || !yCol ? vals.length : aggregateValues(vals, agg),
    count: vals.length,
  }));

  series.sort((a, b) => b.value - a.value);
  const clipped = series.length > 12;
  if (clipped) series = series.slice(0, 12);

  if (series.length === 0) {
    return { svg: '', insight: 'No matching records to chart.' };
  }

  const maxVal = Math.max(...series.map((s) => s.value), 1) * 1.12;
  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;
  const slotW = innerW / series.length;
  const barW = Math.min(54, Math.max(16, slotW * 0.62));

  let bars = '';
  series.forEach((item, i) => {
    const h = Math.max(2, (item.value / maxVal) * innerH);
    const x = PAD.left + i * slotW + (slotW - barW) / 2;
    const y = PAD.top + innerH - h;
    const color = COLORS[i % COLORS.length];
    const metricLabel = agg === 'count' || !yCol ? 'Row Count' : `${agg.toUpperCase()}(${yCol})`;
    const tipTitle = esc(item.label);
    const tipBody = esc(`${metricLabel}: ${formatNumber(item.value)} (${item.count} rows)`);

    bars += `
      <g class="chart-bar-group" data-tip-title="${tipTitle}" data-tip-body="${tipBody}">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}"
              rx="5" fill="${color}" opacity="0.9" style="cursor:pointer;transition:opacity 120ms;" />
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle"
              fill="var(--text-secondary)" font-size="10.5" font-family="var(--font-mono)">${esc(formatCompact(item.value))}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${CHART_H - PAD.bottom + 18}" text-anchor="middle"
              fill="var(--text-secondary)" font-size="11">${esc(truncateLabel(item.label, series.length > 7 ? 10 : 14))}</text>
      </g>
    `;
  });

  const top = series[0];
  const total = series.reduce((a, b) => a + b.value, 0);
  const share = total > 0 ? ((top.value / total) * 100).toFixed(1) : '0';

  const svg = `
    <svg viewBox="0 0 ${CHART_W} ${CHART_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Bar chart">
      ${renderGridAndYAxis(maxVal, 0)}
      ${bars}
    </svg>
  `;

  return {
    svg,
    insight: `Top group: <strong>${esc(top.label)}</strong> (${formatNumber(top.value)}${agg === 'sum' || agg === 'count' ? ` &middot; ${share}% of displayed total` : ''})${clipped ? ' &middot; Showing top 12 groups' : ''}`,
  };
}

export function renderHistogramChart(rows, col) {
  const nums = rows
    .map((r) => r[col])
    .filter((v) => typeof v === 'number' && Number.isFinite(v));

  if (nums.length === 0) {
    return { svg: '', insight: `Column "${esc(col)}" has no numeric values to plot.` };
  }

  const bins = buildHistogram(nums, 12);
  const maxCount = Math.max(...bins.map((b) => b.count), 1) * 1.15;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const minVal = Math.min(...nums);
  const maxVal = Math.max(...nums);

  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;
  const slotW = innerW / bins.length;
  const barW = Math.max(8, slotW - 4);

  let bars = '';
  bins.forEach((b, i) => {
    const h = b.count > 0 ? Math.max(2, (b.count / maxCount) * innerH) : 0;
    const x = PAD.left + i * slotW + 2;
    const y = PAD.top + innerH - h;
    const pct = ((b.count / nums.length) * 100).toFixed(1);
    const tipTitle = esc(`${formatNumber(b.start)} to ${formatNumber(b.end)}`);
    const tipBody = esc(`${b.count} rows (${pct}%)`);

    bars += `
      <g data-tip-title="${tipTitle}" data-tip-body="${tipBody}">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}"
              rx="3" fill="var(--chart-1)" opacity="0.86" style="cursor:pointer;" />
        ${i % 2 === 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${CHART_H - PAD.bottom + 18}" text-anchor="middle" fill="var(--chart-axis)" font-size="10.5" font-family="var(--font-mono)">${esc(formatCompact(b.start))}</text>` : ''}
      </g>
    `;
  });

  // Mean dashed reference line
  const meanRatio = maxVal > minVal ? (mean - minVal) / (maxVal - minVal) : 0.5;
  const meanX = PAD.left + meanRatio * innerW;

  const svg = `
    <svg viewBox="0 0 ${CHART_W} ${CHART_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Histogram">
      ${renderGridAndYAxis(maxCount, 0)}
      ${bars}
      <line x1="${meanX.toFixed(1)}" y1="${PAD.top}" x2="${meanX.toFixed(1)}" y2="${PAD.top + innerH}"
            stroke="var(--danger)" stroke-width="1.6" stroke-dasharray="4 3" />
      <text x="${Math.min(CHART_W - PAD.right - 55, meanX + 6).toFixed(1)}" y="${PAD.top + 12}"
            fill="var(--danger)" font-size="11" font-weight="600" font-family="var(--font-mono)">Mean ${esc(formatCompact(mean))}</text>
    </svg>
  `;

  return {
    svg,
    insight: `Distribution of <strong>${esc(col)}</strong> across <strong>${nums.length}</strong> valid records &middot; Range: <span class="mono">${formatNumber(minVal)} – ${formatNumber(maxVal)}</span>`,
  };
}

export function renderScatterChart(rows, xCol, yCol) {
  const points = [];
  for (const row of rows) {
    const xv = row[xCol];
    const yv = row[yCol];
    if (typeof xv === 'number' && Number.isFinite(xv) && typeof yv === 'number' && Number.isFinite(yv)) {
      points.push({ x: xv, y: yv, row });
    }
  }

  if (points.length < 2) {
    return { svg: '', insight: 'Need at least 2 numeric rows on both axes to render a scatter plot.' };
  }

  const xVals = points.map((p) => p.x);
  const yVals = points.map((p) => p.y);
  const minX = Math.min(...xVals);
  const maxX = Math.max(...xVals);
  const minY = Math.min(...yVals);
  const maxY = Math.max(...yVals);

  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const padMinY = Math.max(0, minY - spanY * 0.08);
  const padMaxY = maxY + spanY * 0.1;

  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;

  const scaleX = (v) => PAD.left + ((v - minX) / spanX) * innerW;
  const scaleY = (v) => PAD.top + innerH - ((v - padMinY) / (padMaxY - padMinY || 1)) * innerH;

  const corr = computeCorrelation(xVals, yVals);
  let trendLine = '';
  if (corr) {
    const y1 = Math.max(padMinY, Math.min(padMaxY, corr.slope * minX + corr.intercept));
    const y2 = Math.max(padMinY, Math.min(padMaxY, corr.slope * maxX + corr.intercept));
    trendLine = `
      <line x1="${scaleX(minX).toFixed(1)}" y1="${scaleY(y1).toFixed(1)}"
            x2="${scaleX(maxX).toFixed(1)}" y2="${scaleY(y2).toFixed(1)}"
            stroke="var(--chart-4)" stroke-width="2" stroke-dasharray="6 4" opacity="0.9" />
    `;
  }

  const xTicks = 5;
  let xAxisMarkup = '';
  for (let i = 0; i <= xTicks; i += 1) {
    const v = minX + (spanX * i) / xTicks;
    const x = scaleX(v);
    xAxisMarkup += `
      <text x="${x.toFixed(1)}" y="${CHART_H - PAD.bottom + 18}" text-anchor="middle"
            fill="var(--chart-axis)" font-size="10.5" font-family="var(--font-mono)">${esc(formatCompact(v))}</text>
    `;
  }

  let dots = '';
  for (const p of points) {
    const cx = scaleX(p.x);
    const cy = scaleY(p.y);
    const labelKey = Object.keys(p.row)[0];
    const tipTitle = esc(`${labelKey}: ${p.row[labelKey]}`);
    const tipBody = esc(`${xCol}: ${formatNumber(p.x)} | ${yCol}: ${formatNumber(p.y)}`);
    dots += `
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8"
              fill="var(--chart-1)" fill-opacity="0.72" stroke="var(--bg-surface)" stroke-width="1.2"
              data-tip-title="${tipTitle}" data-tip-body="${tipBody}" style="cursor:pointer;" />
    `;
  }

  const svg = `
    <svg viewBox="0 0 ${CHART_W} ${CHART_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scatter plot">
      ${renderGridAndYAxis(padMaxY, padMinY)}
      ${xAxisMarkup}
      ${trendLine}
      ${dots}
      <text x="${PAD.left + innerW / 2}" y="${CHART_H - 8}" text-anchor="middle"
            fill="var(--text-muted)" font-size="11">${esc(xCol)}</text>
    </svg>
  `;

  let corrSummary = 'Correlation unavailable';
  if (corr) {
    const absR = Math.abs(corr.r);
    const strength = absR >= 0.7 ? 'Strong' : absR >= 0.4 ? 'Moderate' : absR >= 0.2 ? 'Weak' : 'Negligible';
    const dir = corr.r >= 0 ? 'positive' : 'negative';
    corrSummary = `Pearson <strong>r = ${corr.r.toFixed(3)}</strong> (${strength} ${dir} linear correlation across ${corr.n} pairs)`;
  }

  return { svg, insight: corrSummary };
}

export function renderTimeSeriesChart(rows, dateCol, yCol, agg = 'sum') {
  const buckets = new Map();
  for (const row of rows) {
    const rawDate = row[dateCol];
    if (!rawDate) continue;
    const str = String(rawDate).trim();
    // Group by YYYY-MM when span > 31 unique dates, otherwise keep YYYY-MM-DD
    const dayKey = str.slice(0, 10);
    if (!buckets.has(dayKey)) buckets.set(dayKey, []);
    if (agg === 'count' || !yCol) {
      buckets.get(dayKey).push(1);
    } else if (typeof row[yCol] === 'number' && Number.isFinite(row[yCol])) {
      buckets.get(dayKey).push(row[yCol]);
    }
  }

  let entries = Array.from(buckets.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  if (entries.length > 24) {
    const monthBuckets = new Map();
    for (const [dayKey, vals] of entries) {
      const mKey = dayKey.slice(0, 7);
      if (!monthBuckets.has(mKey)) monthBuckets.set(mKey, []);
      monthBuckets.get(mKey).push(...vals);
    }
    entries = Array.from(monthBuckets.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }

  const series = entries.map(([period, vals]) => ({
    period,
    value: agg === 'count' || !yCol ? vals.length : aggregateValues(vals, agg),
    count: vals.length,
  }));

  if (series.length < 2) {
    return { svg: '', insight: 'Need at least 2 distinct date periods to plot a time series.' };
  }

  const maxVal = Math.max(...series.map((s) => s.value), 1) * 1.12;
  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;

  const pts = series.map((s, i) => ({
    ...s,
    x: PAD.left + (innerW * i) / (series.length - 1),
    y: PAD.top + innerH - (s.value / maxVal) * innerH,
  }));

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(PAD.top + innerH).toFixed(1)} Z`;

  const step = Math.max(1, Math.ceil(pts.length / 7));
  let xLabels = '';
  let dots = '';

  pts.forEach((p, i) => {
    if (i % step === 0 || i === pts.length - 1) {
      xLabels += `
        <text x="${p.x.toFixed(1)}" y="${CHART_H - PAD.bottom + 18}" text-anchor="middle"
              fill="var(--chart-axis)" font-size="10.5" font-family="var(--font-mono)">${esc(p.period)}</text>
      `;
    }
    const metricLabel = agg === 'count' || !yCol ? 'Records' : `${agg.toUpperCase()}(${yCol})`;
    dots += `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5"
              fill="var(--bg-surface)" stroke="var(--chart-1)" stroke-width="2.2"
              data-tip-title="${esc(p.period)}" data-tip-body="${esc(`${metricLabel}: ${formatNumber(p.value)} (${p.count} rows)`)}"
              style="cursor:pointer;" />
    `;
  });

  const peak = [...series].sort((a, b) => b.value - a.value)[0];
  const svg = `
    <svg viewBox="0 0 ${CHART_W} ${CHART_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Time series chart">
      <defs>
        <linearGradient id="tsAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--chart-1)" stop-opacity="0.28" />
          <stop offset="100%" stop-color="var(--chart-1)" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      ${renderGridAndYAxis(maxVal, 0)}
      ${xLabels}
      <path d="${areaPath}" fill="url(#tsAreaGrad)" />
      <path d="${linePath}" fill="none" stroke="var(--chart-1)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
      ${dots}
    </svg>
  `;

  return {
    svg,
    insight: `Peak period: <strong>${esc(peak.period)}</strong> (${formatNumber(peak.value)}) across <strong>${series.length}</strong> intervals`,
  };
}
