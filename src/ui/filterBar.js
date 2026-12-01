const OPERATORS = [
  { value: 'contains', label: 'contains' },
  { value: 'equals', label: 'equals' },
  { value: 'not_equals', label: 'not equals' },
  { value: 'gt', label: '>' },
  { value: 'gte', label: '>=' },
  { value: 'lt', label: '<' },
  { value: 'lte', label: '<=' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'not_empty', label: 'is not empty' },
];

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderFilterBar(container, state, callbacks) {
  if (!state.filtersOpen) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');

  const rowsHtml = state.filters
    .map((rule) => {
      const hideVal = rule.operator === 'is_empty' || rule.operator === 'not_empty';
      const colOptions = state.columns
        .map((col) => `<option value="${esc(col)}" ${col === rule.column ? 'selected' : ''}>${esc(col)}</option>`)
        .join('');
      const opOptions = OPERATORS
        .map((op) => `<option value="${op.value}" ${op.value === rule.operator ? 'selected' : ''}>${op.label}</option>`)
        .join('');

      return `
        <div class="filter-row" data-filter-id="${esc(rule.id)}">
          <select class="select-control select-xs filter-col" aria-label="Filter column">${colOptions}</select>
          <select class="select-control select-xs filter-op" aria-label="Filter operator">${opOptions}</select>
          ${
            hideVal
              ? ''
              : `<input type="text" class="input-control filter-val" value="${esc(rule.value ?? '')}" placeholder="Value..." aria-label="Filter value" />`
          }
          <button type="button" class="btn btn-ghost btn-xs filter-remove" title="Remove condition">✕</button>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    ${rowsHtml || '<div style="font-size:12.5px;color:var(--text-muted);">No filter conditions yet. Add a rule to slice the dataset.</div>'}
    <div class="filter-actions">
      <button type="button" id="btnAddFilterRule" class="btn btn-secondary btn-xs">+ Add Condition</button>
      ${
        state.filters.length > 0 || state.searchQuery
          ? '<button type="button" id="btnClearAllFilters" class="btn btn-ghost btn-xs">Clear All Filters</button>'
          : ''
      }
    </div>
  `;

  container.querySelectorAll('.filter-row').forEach((rowEl) => {
    const id = rowEl.dataset.filterId;
    rowEl.querySelector('.filter-col')?.addEventListener('change', (e) => {
      callbacks.onUpdate(id, { column: e.target.value });
    });
    rowEl.querySelector('.filter-op')?.addEventListener('change', (e) => {
      callbacks.onUpdate(id, { operator: e.target.value });
    });
    const valInput = rowEl.querySelector('.filter-val');
    valInput?.addEventListener('input', (e) => {
      callbacks.onUpdate(id, { value: e.target.value });
    });
    rowEl.querySelector('.filter-remove')?.addEventListener('click', () => {
      callbacks.onRemove(id);
    });
  });

  container.querySelector('#btnAddFilterRule')?.addEventListener('click', callbacks.onAdd);
  container.querySelector('#btnClearAllFilters')?.addEventListener('click', callbacks.onClear);
}
