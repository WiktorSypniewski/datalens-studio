/**
 * Statistical profiling, type inference, anomaly detection, and correlation engine.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

export function isDateString(val) {
  if (typeof val !== 'string') return false;
  if (!ISO_DATE_RE.test(val.trim())) return false;
  return !Number.isNaN(Date.parse(val));
}

function quantile(sorted, q) {
  if (sorted.length === 0) return null;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function buildHistogram(values, binCount = 10) {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [{ start: min, end: max, count: values.length, label: formatNumber(min) }];
  }
  const bins = Math.max(3, Math.min(20, binCount));
  const step = (max - min) / bins;
  const result = Array.from({ length: bins }, (_, i) => ({
    start: min + i * step,
    end: min + (i + 1) * step,
    count: 0,
  }));

  for (const v of values) {
    let idx = Math.floor((v - min) / step);
    if (idx >= bins) idx = bins - 1;
    if (idx < 0) idx = 0;
    result[idx].count += 1;
  }

  return result.map((b) => ({
    ...b,
    label: `${formatCompact(b.start)}–${formatCompact(b.end)}`,
  }));
}

export function inferColumnType(values) {
  const nonNull = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (nonNull.length === 0) return 'string';

  const numCount = nonNull.filter((v) => typeof v === 'number' && Number.isFinite(v)).length;
  if (numCount / nonNull.length >= 0.9) return 'number';

  const boolCount = nonNull.filter((v) => typeof v === 'boolean').length;
  if (boolCount / nonNull.length >= 0.9) return 'boolean';

  const dateCount = nonNull.filter((v) => isDateString(v)).length;
  if (dateCount / nonNull.length >= 0.9) return 'date';

  const uniqueCount = new Set(nonNull.map((v) => String(v))).size;
  if (uniqueCount <= Math.min(18, Math.max(8, Math.floor(nonNull.length * 0.35)))) {
    return 'categorical';
  }
  return 'string';
}

export function profileDataset(columns, rows) {
  const totalRows = rows.length;
  const totalCells = totalRows * columns.length;
  let totalMissing = 0;
  let totalOutliers = 0;

  // Duplicate row check
  const rowSignatures = new Set();
  let duplicateRows = 0;
  for (const row of rows) {
    const sig = columns.map((c) => String(row[c] ?? '__NULL__')).join('\u001F');
    if (rowSignatures.has(sig)) duplicateRows += 1;
    else rowSignatures.add(sig);
  }

  const columnProfiles = columns.map((col) => {
    const rawValues = rows.map((r) => r[col]);
    const nonNull = rawValues.filter((v) => v !== null && v !== undefined && v !== '');
    const missing = totalRows - nonNull.length;
    totalMissing += missing;

    const type = inferColumnType(rawValues);
    const freqMap = new Map();
    for (const v of nonNull) {
      const key = String(v);
      freqMap.set(key, (freqMap.get(key) || 0) + 1);
    }

    const unique = freqMap.size;
    const topValues = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({
        value,
        count,
        pct: nonNull.length ? (count / nonNull.length) * 100 : 0,
      }));

    const base = {
      name: col,
      type,
      count: nonNull.length,
      missing,
      missingPct: totalRows ? (missing / totalRows) * 100 : 0,
      unique,
      topValues,
      stats: null,
      histogram: [],
      outlierCount: 0,
      outlierBounds: null,
    };

    if (type === 'number') {
      const nums = nonNull.filter((v) => typeof v === 'number' && Number.isFinite(v));
      if (nums.length > 0) {
        const sorted = [...nums].sort((a, b) => a - b);
        const sum = nums.reduce((acc, v) => acc + v, 0);
        const mean = sum / nums.length;
        const variance = nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / nums.length;
        const stdDev = Math.sqrt(variance);
        const q1 = quantile(sorted, 0.25);
        const median = quantile(sorted, 0.5);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lowFence = q1 - 1.5 * iqr;
        const highFence = q3 + 1.5 * iqr;
        const outlierCount = iqr > 0 ? nums.filter((v) => v < lowFence || v > highFence).length : 0;

        totalOutliers += outlierCount;
        base.stats = {
          sum,
          min: sorted[0],
          q1,
          median,
          mean,
          q3,
          max: sorted[sorted.length - 1],
          stdDev,
        };
        base.histogram = buildHistogram(nums, 10);
        base.outlierCount = outlierCount;
        base.outlierBounds = iqr > 0 ? { low: lowFence, high: highFence } : null;
      }
    } else if (type === 'date' && nonNull.length > 0) {
      const sortedDates = [...nonNull].sort();
      base.stats = {
        min: sortedDates[0],
        max: sortedDates[sortedDates.length - 1],
      };
    }

    return base;
  });

  const completeness = totalCells > 0 ? ((totalCells - totalMissing) / totalCells) * 100 : 100;
  const dupPenalty = totalRows > 0 ? (duplicateRows / totalRows) * 25 : 0;
  const missingPenalty = (100 - completeness) * 1.4;
  const outlierPenalty = totalCells > 0 ? Math.min(12, (totalOutliers / Math.max(1, totalRows)) * 8) : 0;
  const qualityScore = Math.max(0, Math.min(100, Math.round(100 - dupPenalty - missingPenalty - outlierPenalty)));

  // Rough JSON memory estimate
  const estBytes = rows.length * columns.length * 26;

  return {
    rowCount: totalRows,
    colCount: columns.length,
    totalCells,
    totalMissing,
    missingPct: totalCells > 0 ? (totalMissing / totalCells) * 100 : 0,
    completeness,
    duplicateRows,
    totalOutliers,
    qualityScore,
    estBytes,
    columns: columnProfiles,
    byName: new Map(columnProfiles.map((p) => [p.name, p])),
  };
}

export function computeCorrelation(xVals, yVals) {
  const n = Math.min(xVals.length, yVals.length);
  if (n < 3) return null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += xVals[i];
    sumY += yVals[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xVals[i] - meanX;
    const dy = yVals[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  if (denX === 0 || denY === 0) return null;
  const r = num / Math.sqrt(denX * denY);
  const slope = num / denX;
  const intercept = meanY - slope * meanX;
  return { r, slope, intercept, n };
}

export function formatNumber(val, decimals = 2) {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  if (Math.abs(val) >= 1000 && Number.isInteger(val)) {
    return val.toLocaleString('en-US');
  }
  if (Number.isInteger(val)) return String(val);
  return Number(val.toFixed(decimals)).toLocaleString('en-US', {
    maximumFractionDigits: decimals,
  });
}

export function formatCompact(val) {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(val / 1_000).toFixed(1)}k`;
  if (abs >= 1_000) return `${(val / 1_000).toFixed(2)}k`;
  if (Number.isInteger(val)) return String(val);
  return Number(val.toFixed(1)).toString();
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
