const $ = (selector) => document.querySelector(selector);

const state = {
  keywords: [],
  dirty: false,
  scanning: false,
  selected: new Set(),
  exports: [],
  status: null,
};

// ── API ────────────────────────────────────────────────────

async function api(path, options = {}) {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = { ...(options.headers ?? {}) };

  if (method !== 'GET' && method !== 'HEAD') {
    headers['X-FB-Scan'] = '1';
  }

  let body = options.body;
  if (body !== undefined && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  const response = await fetch(path, { method, headers, body });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error ?? `HTTP ${response.status}`);
  }
  return payload;
}

// ── Toast ──────────────────────────────────────────────────

let toastTimer = null;

function toast(message, isError = false) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.toggle('error', isError);
  element.classList.remove('hidden');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.add('hidden'), 3200);
}

// ── Tab ────────────────────────────────────────────────────

function initTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((candidate) => {
        const active = candidate === tab;
        candidate.classList.toggle('active', active);
        candidate.setAttribute('aria-selected', String(active));
      });

      document.querySelectorAll('.panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === `tab-${tab.dataset.tab}`);
      });

      if (tab.dataset.tab === 'exports') loadExports();
    });
  });
}

// ── Keyword ────────────────────────────────────────────────

function iconButton(content, title, handler, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn icon';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.disabled = Boolean(disabled);

  if (typeof content === 'string') button.textContent = content;
  else button.append(content);

  button.addEventListener('click', handler);
  return button;
}

/**
 * Karakter ↑/↓ tidak selalu tersedia di font stack sistem — di sebagian
 * lingkungan ia jatuh ke glyph lain dan tampak rusak. SVG selalu konsisten.
 */
function chevron(direction) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', direction === 'up' ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4');
  svg.append(path);
  return svg;
}

function markDirty() {
  state.dirty = true;
  $('#btn-save-keywords').disabled = false;
  $('#dirty-dot').classList.remove('hidden');
  updateRunAvailability();
}

function renderKeywords() {
  const tbody = $('#keywords-table tbody');
  tbody.replaceChildren();

  state.keywords.forEach((entry, index) => {
    const row = document.createElement('tr');

    const number = document.createElement('td');
    number.className = 'col-no';
    number.textContent = String(index + 1);

    const keywordCell = document.createElement('td');
    const keywordInput = document.createElement('input');
    keywordInput.type = 'text';
    keywordInput.value = entry.keyword;
    keywordInput.placeholder = 'mis. iphone bekas';
    keywordInput.addEventListener('input', () => {
      entry.keyword = keywordInput.value;
      markDirty();
    });
    keywordCell.append(keywordInput);

    const categoryCell = document.createElement('td');
    const categoryInput = document.createElement('input');
    categoryInput.type = 'text';
    categoryInput.value = entry.category ?? '';
    categoryInput.placeholder = 'opsional';
    categoryInput.addEventListener('input', () => {
      entry.category = categoryInput.value;
      markDirty();
    });
    categoryCell.append(categoryInput);

    const orderCell = document.createElement('td');
    orderCell.className = 'col-order';
    orderCell.append(
      iconButton(chevron('up'), 'Naikkan', () => moveKeyword(index, -1), index === 0),
      iconButton(chevron('down'), 'Turunkan', () => moveKeyword(index, 1), index === state.keywords.length - 1),
    );

    const actionCell = document.createElement('td');
    actionCell.className = 'col-action';
    const deleteButton = iconButton('Hapus', 'Hapus keyword', () => removeKeyword(index));
    deleteButton.classList.add('danger-ghost');
    actionCell.append(deleteButton);

    row.append(number, keywordCell, categoryCell, orderCell, actionCell);
    tbody.append(row);
  });

  $('#keywords-empty').classList.toggle('hidden', state.keywords.length !== 0);
  $('#keywords-meta').textContent = `${state.keywords.length} keyword`;
  $('#btn-save-keywords').disabled = !state.dirty;
  $('#dirty-dot').classList.toggle('hidden', !state.dirty);
  updateRunAvailability();
}

function moveKeyword(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= state.keywords.length) return;

  const [entry] = state.keywords.splice(index, 1);
  state.keywords.splice(target, 0, entry);
  markDirty();
  renderKeywords();
  renderChecklist();
}

function removeKeyword(index) {
  const [removed] = state.keywords.splice(index, 1);
  if (removed) state.selected.delete(removed.keyword);
  markDirty();
  renderKeywords();
  renderChecklist();
}

function addKeyword() {
  state.keywords.push({ keyword: '', category: '' });
  markDirty();
  renderKeywords();
  renderChecklist();

  const inputs = document.querySelectorAll('#keywords-table tbody input[type="text"]');
  const last = inputs[inputs.length - 2];
  if (last) last.focus();
}

async function saveKeywords() {
  const payload = state.keywords.map((entry) => ({
    keyword: entry.keyword.trim(),
    category: entry.category?.trim() || undefined,
  }));

  try {
    const data = await api('/api/keywords', { method: 'PUT', body: { keywords: payload } });
    state.keywords = data.keywords;
    state.dirty = false;
    state.selected = new Set(state.keywords.map((entry) => entry.keyword));
    renderKeywords();
    renderChecklist();
    toast('Keyword tersimpan.');
  } catch (error) {
    toast(error.message, true);
  }
}

// ── Checklist scan ─────────────────────────────────────────

function renderChecklist() {
  const container = $('#scan-keywords');
  container.replaceChildren();

  const valid = new Set(state.keywords.map((entry) => entry.keyword).filter(Boolean));
  for (const keyword of [...state.selected]) {
    if (!valid.has(keyword)) state.selected.delete(keyword);
  }

  for (const entry of state.keywords) {
    if (!entry.keyword) continue;

    const label = document.createElement('label');
    label.className = 'check';
    label.dataset.keyword = entry.keyword;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = state.selected.has(entry.keyword);
    input.addEventListener('change', () => {
      if (input.checked) state.selected.add(entry.keyword);
      else state.selected.delete(entry.keyword);
      syncSelectAll();
      updateRunAvailability();
    });

    const text = document.createElement('span');
    text.className = 'check-keyword';
    text.textContent = entry.keyword;

    const status = document.createElement('span');
    status.className = 'check-status';

    label.append(input, text, status);
    container.append(label);
  }

  syncSelectAll();
  highlightActiveKeyword();
  updateRunAvailability();
}

/**
 * Menandai satu baris keyword yang sedang diproses.
 * Data ini datang dari progress di status scan, bukan dari state lokal.
 */
function highlightActiveKeyword() {
  const active = state.status?.running ? (state.status.progress?.keyword ?? null) : null;

  document.querySelectorAll('#scan-keywords .check').forEach((label) => {
    const isActive = active !== null && label.dataset.keyword === active;
    label.classList.toggle('is-active', isActive);

    const status = label.querySelector('.check-status');
    if (status) status.textContent = isActive ? 'sedang diproses' : '';
  });
}

function syncSelectAll() {
  const selectAll = $('#select-all');
  const total = state.keywords.filter((entry) => entry.keyword).length;
  const selected = state.selected.size;

  selectAll.checked = total > 0 && selected === total;
  selectAll.indeterminate = selected > 0 && selected < total;

  const label = $('#select-all-label');
  if (label) label.textContent = `Pilih semua (${total})`;
}

function updateRunAvailability() {
  const templateOk = state.status ? state.status.templateExists !== false : true;
  const canRun = !state.scanning && !state.dirty && state.selected.size > 0 && templateOk;

  $('#btn-run').disabled = !canRun;
  $('#btn-stop').disabled = !state.scanning;

  const hint = $('#run-hint');
  if (state.status?.waiting) hint.textContent = 'Menunggu verifikasi di jendela Chrome.';
  else if (state.scanning) hint.textContent = 'Scan sedang berjalan.';
  else if (state.dirty) hint.textContent = 'Simpan perubahan keyword dulu.';
  else if (state.selected.size === 0) hint.textContent = 'Pilih minimal satu keyword.';
  else if (!templateOk) hint.textContent = 'Jalankan npm run login dulu.';
  else hint.textContent = `${state.selected.size} keyword siap diproses.`;
}

// ── Status & log ───────────────────────────────────────────

function applyStatus(status) {
  state.status = status;
  state.scanning = status.running;

  const badge = $('#status-badge');
  badge.className = 'badge';

  if (status.waiting) {
    badge.classList.add('warn');
    badge.textContent = 'Menunggu kamu';
  } else if (status.running) {
    badge.classList.add('running');
    badge.textContent = status.progress
      ? `Scan ${status.progress.current}/${status.progress.total}`
      : 'Scan berjalan';
  } else if (status.error) {
    badge.classList.add('error');
    badge.textContent = 'Gagal';
  } else if (status.exitCode === 0) {
    badge.classList.add('ok');
    badge.textContent = 'Siap';
  } else {
    badge.classList.add('idle');
    badge.textContent = 'Siap';
  }

  updateTemplateWarning(status.templateExists);

  const waitingBanner = $('#waiting-banner');
  if (waitingBanner) waitingBanner.classList.toggle('hidden', status.waiting !== true);

  const bar = $('#progress-bar');
  const label = $('#progress-text');
  const percentLabel = $('#progress-percent');

  if (status.running && status.progress) {
    const percent = Math.round(
      (status.progress.current / Math.max(1, status.progress.total)) * 100,
    );
    bar.style.width = `${percent}%`;
    label.textContent = `${status.progress.current}/${status.progress.total} · ${status.progress.keyword}`;
    percentLabel.textContent = `${percent}% selesai`;
  } else {
    bar.style.width = '0%';
    label.textContent = status.error ? 'Scan terakhir gagal.' : 'Siap memulai scan.';
    percentLabel.textContent = '';
  }

  highlightActiveKeyword();
  updateRunAvailability();
}

function appendLog(entry) {
  const log = $('#log');
  const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;

  const line = document.createElement('div');
  line.className = `line ${entry.stream}`;
  line.textContent = entry.line;
  log.append(line);

  while (log.childElementCount > 500) {
    log.firstElementChild.remove();
  }

  if (nearBottom) log.scrollTop = log.scrollHeight;
}

function connectLog() {
  const source = new EventSource('/api/scan/log');

  source.onopen = () => {
    // Server mengirim ulang isi buffer setiap koneksi, jadi bersihkan dulu
    // agar reconnect tidak menghasilkan baris ganda.
    $('#log').replaceChildren();
  };

  source.onmessage = (event) => {
    try {
      appendLog(JSON.parse(event.data));
    } catch {
      // abaikan payload yang tidak dikenali
    }
  };

  source.addEventListener('state', (event) => {
    try {
      applyStatus(JSON.parse(event.data));
    } catch {
      // abaikan
    }
  });

  source.addEventListener('end', () => {
    refreshStatus();
    loadExports();
  });
}

function updateTemplateWarning(templateExists) {
  const show = templateExists === false;

  for (const selector of ['#warning-keywords', '#warning-scan']) {
    const element = $(selector);
    element.classList.toggle('hidden', !show);
    element.replaceChildren();

    if (!show) continue;

    const code = document.createElement('code');
    code.textContent = 'npm run login';
    element.append('Template pencarian belum ada. Jalankan ', code, ' di terminal, lalu muat ulang halaman ini.');
  }
}

// ── Aksi scan ──────────────────────────────────────────────

async function runScan() {
  if (state.dirty) {
    toast('Simpan perubahan keyword dulu.', true);
    return;
  }

  const total = state.keywords.filter((entry) => entry.keyword).length;
  const keywords = state.selected.size === total ? null : [...state.selected];
  const pdf = $('#pdf-toggle').checked;

  try {
    const result = await api('/api/scan', { method: 'POST', body: { keywords, pdf } });
    toast(`Scan dimulai · ${result.keywords.length} keyword.`);
    state.scanning = true;
    updateRunAvailability();
  } catch (error) {
    toast(error.message, true);
  }
}

async function stopScan() {
  try {
    await api('/api/scan/stop', { method: 'POST' });
    toast('Permintaan stop dikirim. Menunggu proses berhenti.');
  } catch (error) {
    toast(error.message, true);
  }
}

async function refreshStatus() {
  try {
    applyStatus(await api('/api/scan/status'));
  } catch {
    // server mungkin sedang restart
  }
}

// ── Export ─────────────────────────────────────────────────

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('id-ID', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function loadExports() {
  try {
    const data = await api('/api/exports');
    state.exports = data.exports ?? [];
    renderExports();
  } catch (error) {
    toast(error.message, true);
  }
}

function renderExports() {
  const tbody = $('#exports-table tbody');
  tbody.replaceChildren();

  for (const entry of state.exports) {
    const row = document.createElement('tr');

    const file = document.createElement('td');
    file.textContent = entry.file;

    const type = document.createElement('td');
    type.className = 'col-type';
    const badge = document.createElement('span');
    badge.className = `badge type-${entry.type}`;
    badge.textContent = entry.type.toUpperCase();
    type.append(badge);

    const date = document.createElement('td');
    date.textContent = formatDate(entry.modifiedAt);

    const items = document.createElement('td');
    items.textContent = entry.newItems === null ? '—' : String(entry.newItems);

    const size = document.createElement('td');
    size.textContent = formatBytes(entry.size);

    const actions = document.createElement('td');
    actions.className = 'col-action';

    const download = document.createElement('a');
    download.className = 'btn icon';
    download.href = `/api/exports/${encodeURIComponent(entry.file)}/download`;
    download.textContent = 'Download';
    download.setAttribute('download', entry.file);

    const preview = iconButton('Preview', 'Preview isi file', () =>
      previewExport(entry.file),
    );

    actions.append(download, preview);

    row.append(file, type, date, items, size, actions);
    tbody.append(row);
  }

  $('#exports-empty').classList.toggle('hidden', state.exports.length !== 0);
  $('#exports-meta').textContent = `${state.exports.length} file`;
}

async function previewExport(file) {
  try {
    const data = await api(`/api/exports/${encodeURIComponent(file)}/preview`);
    openPreview(file, data);
  } catch (error) {
    toast(error.message, true);
  }
}

function openPreview(file, data) {
  $('#preview-title').textContent = file;
  const body = $('#preview-body');
  body.replaceChildren();

  if (data.type === 'pdf') {
    const frame = document.createElement('iframe');
    frame.src = data.url;
    frame.title = `Preview ${file}`;
    body.append(frame);
  } else {
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';

    const table = document.createElement('table');
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');

    for (const header of data.headers ?? []) {
      const th = document.createElement('th');
      th.textContent = header;
      headRow.append(th);
    }
    thead.append(headRow);

    const tbody = document.createElement('tbody');
    for (const cells of data.rows ?? []) {
      const row = document.createElement('tr');
      for (const value of cells) {
        const td = document.createElement('td');
        td.textContent = value;
        row.append(td);
      }
      tbody.append(row);
    }

    table.append(thead, tbody);
    wrap.append(table);

    if ((data.rows ?? []).length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'File tidak memiliki baris data.';
      wrap.append(empty);
    } else if (data.truncated) {
      const note = document.createElement('p');
      note.className = 'empty';
      note.textContent = `Menampilkan 200 dari ${data.totalRows} baris. Unduh file untuk melihat semuanya.`;
      wrap.append(note);
    }

    body.append(wrap);
  }

  $('#preview-modal').classList.remove('hidden');
}

function closePreview() {
  $('#preview-modal').classList.add('hidden');
  $('#preview-body').replaceChildren();
}

// ── Bootstrap ──────────────────────────────────────────────

function wireButtons() {
  $('#btn-add-keyword').addEventListener('click', addKeyword);
  $('#btn-save-keywords').addEventListener('click', saveKeywords);
  $('#btn-run').addEventListener('click', runScan);
  $('#btn-stop').addEventListener('click', stopScan);
  $('#btn-refresh-exports').addEventListener('click', loadExports);
  $('#preview-close').addEventListener('click', closePreview);
  $('#btn-cancel-waiting').addEventListener('click', stopScan);

  $('#btn-copy-log').addEventListener('click', async () => {
    const text = $('#log').innerText;
    if (!text.trim()) {
      toast('Log masih kosong.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Log disalin ke clipboard.');
    } catch {
      toast('Gagal menyalin log.', true);
    }
  });

  $('#btn-clear-log').addEventListener('click', () => {
    // Hanya membersihkan tampilan. Buffer di server tetap utuh dan dikirim
    // ulang saat koneksi SSE dibuka kembali.
    $('#log').replaceChildren();
  });

  $('#select-all').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selected = new Set(
        state.keywords.map((entry) => entry.keyword).filter(Boolean),
      );
    } else {
      state.selected.clear();
    }
    renderChecklist();
  });

  $('#preview-modal').addEventListener('click', (event) => {
    if (event.target === $('#preview-modal')) closePreview();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#preview-modal').classList.contains('hidden')) {
      closePreview();
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (!state.dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

async function init() {
  initTabs();
  wireButtons();
  connectLog();

  try {
    const data = await api('/api/keywords');
    state.keywords = data.keywords ?? [];
    state.selected = new Set(state.keywords.map((entry) => entry.keyword));
  } catch (error) {
    toast(error.message, true);
  }

  renderKeywords();
  renderChecklist();

  await refreshStatus();
  await loadExports();

  setInterval(refreshStatus, 4_000);
}

init();
