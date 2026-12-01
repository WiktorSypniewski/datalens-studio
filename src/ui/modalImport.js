import { parseAuto } from '../data/parser.js';

export function initImportModal({ onDatasetLoaded }) {
  const modal = document.getElementById('importModal');
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const pasteInput = document.getElementById('pasteInput');
  const errorBox = document.getElementById('importError');
  const btnClose = document.getElementById('btnCloseModal');
  const btnCancel = document.getElementById('btnCancelImport');
  const btnConfirm = document.getElementById('btnConfirmPaste');

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function open() {
    clearError();
    modal.classList.remove('hidden');
    pasteInput.focus();
  }

  function close() {
    modal.classList.add('hidden');
    fileInput.value = '';
    clearError();
  }

  function ingestText(rawText, name) {
    clearError();
    try {
      const parsed = parseAuto(rawText, name);
      if (parsed.rows.length === 0 || parsed.columns.length === 0) {
        throw new Error('Parsed dataset contains zero rows or columns.');
      }
      onDatasetLoaded({
        id: `custom-${Date.now()}`,
        name: name || `Pasted ${parsed.format}`,
        sourceLabel: parsed.format,
        columns: parsed.columns,
        rows: parsed.rows,
      });
      pasteInput.value = '';
      close();
    } catch (err) {
      showError(err.message || 'Failed to parse file. Please verify CSV or JSON formatting.');
    }
  }

  function handleFile(file) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showError('File exceeds 15 MB client-side limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => ingestText(String(reader.result || ''), file.name);
    reader.onerror = () => showError('Could not read file from disk.');
    reader.readAsText(file);
  }

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleFile(e.target.files[0]);
  });

  ['dragenter', 'dragover'].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((ev) => {
    dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  btnConfirm.addEventListener('click', () => {
    const raw = pasteInput.value.trim();
    if (!raw) {
      showError('Paste CSV or JSON text above, or drop a file first.');
      return;
    }
    ingestText(raw, '');
  });

  btnClose.addEventListener('click', close);
  btnCancel.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      close();
    }
  });

  return { open, close };
}
