/**
 * Pure, immutable dataset cleaning transformations.
 */

export function deduplicateRows(columns, rows) {
  const seen = new Set();
  const next = [];
  let removed = 0;

  for (const row of rows) {
    const sig = columns.map((c) => String(row[c] ?? '__NULL__')).join('\u001F');
    if (seen.has(sig)) {
      removed += 1;
    } else {
      seen.add(sig);
      next.push({ ...row });
    }
  }

  return {
    rows: next,
    changed: removed > 0,
    summary: removed > 0
      ? `Removed ${removed} duplicate ${removed === 1 ? 'row' : 'rows'}.`
      : 'No duplicate rows found.',
  };
}

export function imputeNumericMedian(profile, rows) {
  const numericCols = profile.columns.filter((c) => c.type === 'number' && c.missing > 0 && c.stats);
  if (numericCols.length === 0) {
    return { rows, changed: false, summary: 'No missing numeric values to impute.' };
  }

  const medians = new Map(numericCols.map((c) => [c.name, Number(c.stats.median.toFixed(2))]));
  let filled = 0;

  const next = rows.map((row) => {
    const copy = { ...row };
    for (const [col, med] of medians.entries()) {
      if (copy[col] === null || copy[col] === undefined || copy[col] === '') {
        copy[col] = med;
        filled += 1;
      }
    }
    return copy;
  });

  return {
    rows: next,
    changed: filled > 0,
    summary: `Imputed ${filled} missing numeric ${filled === 1 ? 'cell' : 'cells'} using column medians.`,
  };
}

export function imputeCategoricalMode(profile, rows) {
  const catCols = profile.columns.filter(
    (c) => (c.type === 'categorical' || c.type === 'string' || c.type === 'boolean') && c.missing > 0 && c.topValues.length > 0
  );
  if (catCols.length === 0) {
    return { rows, changed: false, summary: 'No missing categorical values to fill.' };
  }

  const modes = new Map(
    catCols.map((c) => {
      const top = c.topValues[0].value;
      const val = c.type === 'boolean' ? top === 'true' : top;
      return [c.name, val];
    })
  );

  let filled = 0;
  const next = rows.map((row) => {
    const copy = { ...row };
    for (const [col, modeVal] of modes.entries()) {
      if (copy[col] === null || copy[col] === undefined || copy[col] === '') {
        copy[col] = modeVal;
        filled += 1;
      }
    }
    return copy;
  });

  return {
    rows: next,
    changed: filled > 0,
    summary: `Filled ${filled} missing categorical ${filled === 1 ? 'cell' : 'cells'} with column mode.`,
  };
}

export function trimWhitespace(columns, rows) {
  let cleaned = 0;
  const next = rows.map((row) => {
    const copy = { ...row };
    for (const col of columns) {
      if (typeof copy[col] === 'string') {
        const normalized = copy[col].trim().replace(/\s{2,}/g, ' ');
        if (normalized !== copy[col]) {
          copy[col] = normalized;
          cleaned += 1;
        }
      }
    }
    return copy;
  });

  return {
    rows: next,
    changed: cleaned > 0,
    summary: cleaned > 0
      ? `Normalized whitespace across ${cleaned} ${cleaned === 1 ? 'cell' : 'cells'}.`
      : 'All text cells are already clean.',
  };
}
