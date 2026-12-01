/**
 * Client-side CSV / TSV / JSON parser and serializer.
 * Handles RFC-4180 CSV quoting, auto-delimiter detection, and nested JSON flattening.
 */

const NULL_TOKENS = new Set(['', 'null', 'na', 'n/a', 'nan', 'none', 'undefined', '-']);

export function isNullish(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') return NULL_TOKENS.has(val.trim().toLowerCase());
  return false;
}

export function coerceValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'boolean') return raw;

  const str = String(raw).trim();
  if (NULL_TOKENS.has(str.toLowerCase())) return null;

  if (str.toLowerCase() === 'true') return true;
  if (str.toLowerCase() === 'false') return false;

  // Numeric detection (avoid coercing IDs with leading zeros like "00123" or ISO dates)
  if (/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(str) && !/^0\d+/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) return num;
  }

  return str;
}

function detectDelimiter(sampleText) {
  const firstLines = sampleText.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 6);
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = firstLines.map((line) => {
      let inQuotes = false;
      let count = 0;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === delim && !inQuotes) count += 1;
      }
      return count;
    });
    const min = Math.min(...counts);
    const max = Math.max(...counts);
    if (min > 0) {
      const consistency = min === max ? 2 : 1;
      const score = min * consistency;
      if (score > bestScore) {
        bestScore = score;
        best = delim;
      }
    }
  }
  return best;
}

export function parseCsv(rawText) {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) {
    throw new Error('Input is empty. Provide at least a header row and one data row.');
  }

  const delimiter = detectDelimiter(text);
  const matrix = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      matrix.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      matrix.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    matrix.push(row);
  }

  const nonEmpty = matrix.filter((r) => r.some((cell) => String(cell).trim() !== ''));
  if (nonEmpty.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const seenHeaders = new Map();
  const columns = nonEmpty[0].map((h, idx) => {
    const base = String(h).trim() || `column_${idx + 1}`;
    const count = seenHeaders.get(base) || 0;
    seenHeaders.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const rows = nonEmpty.slice(1).map((cells) => {
    const obj = {};
    for (let c = 0; c < columns.length; c += 1) {
      obj[columns[c]] = coerceValue(cells[c] ?? null);
    }
    return obj;
  });

  return { columns, rows, format: delimiter === '\t' ? 'TSV' : 'CSV' };
}

function flattenObject(obj, prefix = '', target = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      flattenObject(value, fullKey, target);
    } else if (Array.isArray(value)) {
      target[fullKey] = value.map((item) => (typeof item === 'object' ? JSON.stringify(item) : item)).join(', ');
    } else {
      target[fullKey] = coerceValue(value);
    }
  }
  return target;
}

export function parseJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText.replace(/^\uFEFF/, '').trim());
  } catch (err) {
    throw new Error(`Invalid JSON syntax: ${err.message}`);
  }

  let records = parsed;
  if (!Array.isArray(parsed) && parsed && typeof parsed === 'object') {
    const arrayKey = Object.keys(parsed).find((k) => Array.isArray(parsed[k]));
    if (arrayKey) {
      records = parsed[arrayKey];
    } else {
      records = [parsed];
    }
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('JSON must contain a non-empty array of objects.');
  }

  const flattened = records.map((item, idx) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Item at index ${idx} is not a JSON object.`);
    }
    return flattenObject(item);
  });

  const colSet = new Set();
  for (const rec of flattened) {
    Object.keys(rec).forEach((k) => colSet.add(k));
  }
  const columns = Array.from(colSet);
  const rows = flattened.map((rec) => {
    const normalized = {};
    for (const col of columns) {
      normalized[col] = col in rec ? rec[col] : null;
    }
    return normalized;
  });

  return { columns, rows, format: 'JSON' };
}

export function parseAuto(rawText, filename = '') {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('Cannot parse empty input.');
  }

  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return parseJson(trimmed);
  }
  return parseCsv(trimmed);
}

export function serializeCsv(columns, rows) {
  const escape = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = columns.map(escape).join(',');
  const lines = rows.map((row) => columns.map((col) => escape(row[col])).join(','));
  return [header, ...lines].join('\r\n');
}

export function serializeJson(columns, rows) {
  const projected = rows.map((row) => {
    const out = {};
    for (const col of columns) out[col] = row[col] ?? null;
    return out;
  });
  return JSON.stringify(projected, null, 2);
}
