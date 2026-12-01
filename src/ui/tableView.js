import { formatNumber } from '../data/profiler.js';

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightText(text, query) {
  const safe = esc(text);
  if (!query) return safe;
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escapedQuery})`, 'gi');
  return safe.replace(re, '<mark class="cell-highlight">$1</mark>');
}

export function renderDataTable({
  container,
  columns,
  rows,
  profile,
  sortCol,
  sortDir,
  searchQuery,
  page,
  pageSize,
  compact = false,
  onSort,
  onPageChange,
}) {
  if (rows.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p style="margin:0;font-weight:500;color:var(--text-primary);">No matching rows</p>
        <p style="margin:4px 0 0;font-size:12.5px;">Try clearing your search query or adjusting active filter rules.</p>
      </div>
    `;
    return;
  }

  const effectiveSize = compact ? 8 : pageSize;
  const totalPages = Math.max(1, Math.ceil(rows.length / effectiveSize));
  const safePage = compact ? 1 : Math.min(page, totalPages);
  const startIdx = (safePage - 1) * effectiveSize;
  const slice = rows.slice(startIdx, startIdx + effectiveSize);
  const query = searchQuery.trim();

  const headerHtml = columns
    .map((col) => {
      const colProf = profile.byName.get(col);
      const type = colProf ? colProf.type : 'string';
      const isSorted = sortCol === col;
      const arrow = isSorted ? (sortDir === 'asc' ? '▲' : '▼') : '';
      return `
        <th data-sort-col="${esc(col)}" title="Sort by ${esc(col)} (${type})">
          <span class="th-inner">
            <span class="type-dot type-${type}"></span>
            <span>${esc(col)}</span>
            ${arrow ? `<span class="sort-indicator">${arrow}</span>` : ''}
          </span>
        </th>
      `;
    })
    .join('');

  const bodyHtml = slice
    .map((row) => {
      const cells = columns
        .map((col) => {
          const val = row[col];
          const colProf = profile.byName.get(col);
          if (val === null || val === undefined || val === '') {
            return '<td><span class="cell-null">null</span></td>';
          }
          if (typeof val === 'number') {
            const bounds = colProf?.outlierBounds;
            const isOutlier = bounds && (val < bounds.low || val > bounds.high);
            const formatted = formatNumber(val, 2);
            return `<td class="cell-num ${isOutlier ? 'cell-outlier' : ''}" title="${isOutlier ? 'Statistical outlier (IQR 1.5x)' : formatted}">${highlightText(formatted, query)}</td>`;
          }
          if (typeof val === 'boolean') {
            return `<td><span class="badge ${val ? 'badge-success' : 'badge-neutral'}">${val ? 'true' : 'false'}</span></td>`;
          }
          const str = String(val);
          return `<td title="${esc(str)}">${highlightText(str, query)}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const footerHtml = compact
    ? `
      <div class="table-footer">
        <span>Showing first <strong>${slice.length}</strong> of <strong>${rows.length.toLocaleString('en-US')}</strong> matching rows</span>
        <span style="color:var(--text-muted);">Amber numbers indicate IQR statistical outliers</span>
      </div>
    `
    : `
      <div class="table-footer">
        <span>Showing <strong>${startIdx + 1}–${startIdx + slice.length}</strong> of <strong>${rows.length.toLocaleString('en-US')}</strong> matching rows</span>
        <div class="pagination">
          <button class="btn btn-secondary btn-xs" data-page="${safePage - 1}" ${safePage <= 1 ? 'disabled' : ''}>Prev</button>
          <span class="mono" style="padding:0 6px;">Page ${safePage} / ${totalPages}</span>
          <button class="btn btn-secondary btn-xs" data-page="${safePage + 1}" ${safePage >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;

  container.innerHTML = `
    <div class="table-scroll">
      <table class="data-table">
        <thead><tr>${headerHtml}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    ${footerHtml}
  `;

  container.querySelectorAll('th[data-sort-col]').forEach((th) => {
    th.addEventListener('click', () => onSort(th.dataset.sortCol));
  });

  if (!compact && onPageChange) {
    container.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => onPageChange(Number(btn.dataset.page)));
    });
  }
}
