(function () {
  'use strict';

  const S = window.COCShared;
  const F = window.COCFormula;
  const { store, debounce, escapeHtml, icon, openMenu, modal, snackbar, uid, copyText } = S;

  const COLS = 26;
  const ROWS = 100;
  const STORAGE_KEY = 'sheets.workbook.v1';
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const gridViewport = $('#gridViewport');
  const gridTable = $('#gridTable');
  const nameBox = $('#nameBox');
  const formulaInput = $('#formulaInput');
  const sheetTabs = $('#sheetTabs');
  const selectionStats = $('#selectionStats');
  const docTitle = $('#docTitle');
  const toolbar = $('#toolbar');
  const menubar = $('#menubar');

  function makeSheet(name) {
    return { id: uid(), name: name, cells: {}, colWidths: {}, merges: [] };
  }

  function makeWorkbook() {
    const sheet = makeSheet('Sheet1');
    return { title: 'Untitled spreadsheet', sheets: [sheet], activeSheetId: sheet.id };
  }

  let wb = store.get(STORAGE_KEY, null);
  if (!wb || !Array.isArray(wb.sheets) || !wb.sheets.length) wb = makeWorkbook();
  wb.sheets.forEach(function (sheet) {
    sheet.cells = sheet.cells || {};
    sheet.colWidths = sheet.colWidths || {};
    sheet.merges = sheet.merges || [];
  });
  if (!wb.sheets.some(function (sheet) { return sheet.id === wb.activeSheetId; })) wb.activeSheetId = wb.sheets[0].id;

  let selection = { anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } };
  let editing = null;
  let dragging = false;
  let clipboard = null;
  let paintStyle = null;
  let cellNodes = [];
  let evaluated = {};
  let undoStack = [];
  let redoStack = [];

  const persist = debounce(function () {
    store.set(STORAGE_KEY, wb);
  }, 180);

  function activeSheet() {
    return wb.sheets.find(function (sheet) { return sheet.id === wb.activeSheetId; }) || wb.sheets[0];
  }

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

  function range() {
    const a = selection.anchor;
    const f = selection.focus;
    return {
      r1: Math.min(a.r, f.r), c1: Math.min(a.c, f.c),
      r2: Math.max(a.r, f.r), c2: Math.max(a.c, f.c)
    };
  }

  function isSingle() {
    const r = range();
    return r.r1 === r.r2 && r.c1 === r.c2;
  }

  function cellKey(r, c) { return F.refName(r, c); }

  function getCell(r, c) {
    return activeSheet().cells[cellKey(r, c)];
  }

  function ensureCell(r, c) {
    const sheet = activeSheet();
    const key = cellKey(r, c);
    let cell = sheet.cells[key];
    if (!cell) {
      cell = { v: '', s: {} };
      sheet.cells[key] = cell;
    }
    if (!cell.s) cell.s = {};
    return cell;
  }

  function rawAt(r, c) {
    const cell = getCell(r, c);
    return cell ? cell.v : '';
  }

  function activeRaw() { return rawAt(selection.focus.r, selection.focus.c); }
  function activeStyle() {
    const cell = getCell(selection.focus.r, selection.focus.c);
    return (cell && cell.s) || {};
  }

  function snapshot() {
    return JSON.stringify({ wb: wb, selection: selection });
  }

  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 80) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function restoreSnapshot(text) {
    const data = JSON.parse(text);
    wb = data.wb;
    wb.sheets.forEach(function (sheet) {
      sheet.cells = sheet.cells || {};
      sheet.colWidths = sheet.colWidths || {};
    });
    selection = data.selection || selection;
    if (!wb.sheets.some(function (sheet) { return sheet.id === wb.activeSheetId; })) wb.activeSheetId = wb.sheets[0].id;
    docTitle.value = wb.title;
    clampSelection();
    buildGrid();
    refreshAll();
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    restoreSnapshot(undoStack.pop());
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    restoreSnapshot(redoStack.pop());
  }

  function clampSelection() {
    selection.anchor.r = clamp(selection.anchor.r, 0, ROWS - 1);
    selection.anchor.c = clamp(selection.anchor.c, 0, COLS - 1);
    selection.focus.r = clamp(selection.focus.r, 0, ROWS - 1);
    selection.focus.c = clamp(selection.focus.c, 0, COLS - 1);
  }

  function buildGrid() {
    const sheet = activeSheet();
    let totalWidth = 46;
    let html = '<colgroup><col style="width:46px">';
    for (let c = 0; c < COLS; c++) {
      const width = sheet.colWidths[c] || 100;
      totalWidth += width;
      html += '<col style="width:' + width + 'px">';
    }
    html += '</colgroup><thead><tr><th class="corner" aria-hidden="true"></th>';
    for (let c = 0; c < COLS; c++) html += '<th class="col-header" data-c="' + c + '">' + F.colName(c) + '</th>';
    html += '</tr></thead><tbody>';
    for (let r = 0; r < ROWS; r++) {
      html += '<tr><th class="row-header" data-r="' + r + '">' + (r + 1) + '</th>';
      for (let c = 0; c < COLS; c++) {
        html += '<td class="cell" data-r="' + r + '" data-c="' + c + '"></td>';
      }
      html += '</tr>';
    }
    html += '</tbody>';
    gridTable.innerHTML = html;
    gridTable.style.width = totalWidth + 'px';
    cellNodes = [];
    for (let r = 0; r < ROWS; r++) {
      const row = gridTable.tBodies[0].rows[r];
      const line = [];
      for (let c = 0; c < COLS; c++) line.push(row.cells[c + 1]);
      cellNodes.push(line);
    }
  }

  function formatNumber(value, style) {
    const fmt = style && style.fmt;
    const decimals = style && typeof style.decimals === 'number' ? style.decimals : null;
    if (fmt === 'currency') {
      return '$' + value.toLocaleString('en-US', { minimumFractionDigits: decimals == null ? 2 : decimals, maximumFractionDigits: decimals == null ? 2 : decimals });
    }
    if (fmt === 'percent') {
      return (value * 100).toLocaleString('en-US', { minimumFractionDigits: decimals == null ? 0 : decimals, maximumFractionDigits: decimals == null ? 0 : decimals }) + '%';
    }
    if (fmt === 'number') {
      return value.toLocaleString('en-US', { minimumFractionDigits: decimals == null ? 0 : decimals, maximumFractionDigits: decimals == null ? 2 : decimals });
    }
    if (Number.isInteger(value)) return String(value);
    const rounded = Math.round(value * 1e10) / 1e10;
    return String(rounded);
  }

  function displayOf(raw, value, style) {
    if (value instanceof F.FormulaError) return value.code;
    if (raw != null && String(raw).charAt(0) === "'") return String(raw).slice(1);
    if (value === undefined || value === null) return '';
    if (typeof value === 'number') return formatNumber(value, style);
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    return String(value);
  }

  function applyCellStyle(td, style, value) {
    const s = style || {};
    td.style.fontWeight = s.b ? '600' : '';
    td.style.fontStyle = s.i ? 'italic' : '';
    const decorations = [];
    if (s.u) decorations.push('underline');
    if (s.strike) decorations.push('line-through');
    td.style.textDecoration = decorations.join(' ');
    td.style.textAlign = s.align || (typeof value === 'number' ? 'right' : '');
    td.style.whiteSpace = s.wrap ? 'normal' : 'nowrap';
    td.style.lineHeight = s.wrap ? '16px' : '23px';
    td.style.verticalAlign = s.wrap ? 'top' : '';
    td.style.backgroundColor = s.bg || '';
    td.style.color = s.color || '';
    td.style.fontFamily = s.ff ? '"' + s.ff + '", Arial, sans-serif' : '';
    td.style.fontSize = s.fs ? s.fs + 'px' : '';
    td.style.boxShadow = '';
    td.style.borderBottom = '';
    if (s.border === 'all') td.style.boxShadow = 'inset 0 0 0 1px #202124';
    else if (s.border === 'outer') td.style.boxShadow = 'inset 0 0 0 1px #202124';
    else if (s.border === 'bottom') td.style.borderBottom = '2px solid #202124';
    td.style.paddingTop = s.wrap ? '3px' : '';
  }

  function refreshValues() {
    const sheet = activeSheet();
    const evaluator = F.createEvaluator(sheet);
    evaluated = evaluator.evaluateAll();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const td = cellNodes[r][c];
        const key = cellKey(r, c);
        const cell = sheet.cells[key];
        const raw = cell ? cell.v : undefined;
        const isFormula = typeof raw === 'string' && raw.charAt(0) === '=';
        const value = isFormula ? evaluated[key] : F.parseLiteral(raw);
        const style = (cell && cell.s) || {};
        const display = displayOf(raw, value, style);
        td.textContent = display;
        td.title = display.length > 12 ? display : '';
        td.className = 'cell' + (value instanceof F.FormulaError ? ' error' : '') + (typeof value === 'number' && !style.align ? ' number' : '');
        applyCellStyle(td, style, value);
      }
    }
  }

  function refreshSelection() {
    const rng = range();
    const focus = selection.focus;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const td = cellNodes[r][c];
        const inRange = r >= rng.r1 && r <= rng.r2 && c >= rng.c1 && c <= rng.c2;
        const isActive = r === focus.r && c === focus.c;
        td.classList.toggle('selected', inRange && !isActive);
        td.classList.toggle('active', isActive);
      }
    }
    $$('.col-header', gridTable).forEach(function (th) {
      const c = Number(th.dataset.c);
      th.classList.toggle('header-active', c === focus.c);
      th.classList.toggle('header-selected', c >= rng.c1 && c <= rng.c2 && c !== focus.c);
    });
    $$('.row-header', gridTable).forEach(function (th) {
      const r = Number(th.dataset.r);
      th.classList.toggle('header-active', r === focus.r);
      th.classList.toggle('header-selected', r >= rng.r1 && r <= rng.r2 && r !== focus.r);
    });
    nameBox.value = isSingle() ? cellKey(focus.r, focus.c) : cellKey(rng.r1, rng.c1) + ':' + cellKey(rng.r2, rng.c2);
    formulaInput.value = editing ? editing.draft : activeRaw();
    updateStats();
  }

  function updateStats() {
    const rng = range();
    let count = 0;
    let sum = 0;
    for (let r = rng.r1; r <= rng.r2; r++) {
      for (let c = rng.c1; c <= rng.c2; c++) {
        const value = evaluated[cellKey(r, c)];
        if (typeof value === 'number') { count++; sum += value; }
      }
    }
    if (!count || (isSingle() && !count)) {
      selectionStats.innerHTML = '';
      return;
    }
    selectionStats.innerHTML = '<span>Sum: <b>' + formatNumber(sum) + '</b></span>' +
      '<span>Average: <b>' + formatNumber(sum / count) + '</b></span>' +
      '<span>Count: <b>' + count + '</b></span>';
  }

  function refreshTabs() {
    sheetTabs.innerHTML = '';
    wb.sheets.forEach(function (sheet) {
      const tab = document.createElement('div');
      tab.className = 'sheet-tab' + (sheet.id === wb.activeSheetId ? ' active' : '');
      tab.dataset.id = sheet.id;
      tab.textContent = sheet.name;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('tabindex', sheet.id === wb.activeSheetId ? '0' : '-1');
      tab.setAttribute('aria-selected', sheet.id === wb.activeSheetId ? 'true' : 'false');
      tab.addEventListener('click', function () { switchSheet(sheet); });
      tab.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); switchSheet(sheet); }
        else if (event.key === 'F2') { event.preventDefault(); renameSheet(sheet, tab); }
      });
      tab.addEventListener('dblclick', function () { renameSheet(sheet, tab); });
      tab.addEventListener('contextmenu', function (event) {
        event.preventDefault();
        openMenu(tab, [
          { label: 'Rename', icon: 'edit', action: function () { renameSheet(sheet, tab); } },
          { label: 'Duplicate', icon: 'content_copy', action: function () { duplicateSheet(sheet); } },
          'separator',
          { label: 'Delete', icon: 'delete', disabled: wb.sheets.length === 1, action: function () { deleteSheet(sheet); } }
        ]);
      });
      sheetTabs.appendChild(tab);
    });
  }

  function switchSheet(sheet) {
    if (sheet.id === wb.activeSheetId) return;
    if (editing) commitEditing();
    wb.activeSheetId = sheet.id;
    selection = { anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } };
    persist();
    buildGrid();
    refreshAll();
    gridViewport.focus();
  }

  function renameSheet(sheet, tab) {
    const input = document.createElement('input');
    input.className = 'sheet-tab-input';
    input.value = sheet.name;
    tab.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      if (save && input.value.trim() && input.value.trim() !== sheet.name) {
        pushUndo();
        sheet.name = input.value.trim();
        persist();
      }
      refreshTabs();
    }
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') finish(true);
      else if (event.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', function () { finish(true); });
  }

  function duplicateSheet(sheet) {
    pushUndo();
    const copy = JSON.parse(JSON.stringify(sheet));
    copy.id = uid();
    copy.name = sheet.name + ' copy';
    wb.sheets.splice(wb.sheets.indexOf(sheet) + 1, 0, copy);
    wb.activeSheetId = copy.id;
    persist();
    buildGrid();
    refreshAll();
  }

  function deleteSheet(sheet) {
    if (wb.sheets.length === 1) return;
    pushUndo();
    wb.sheets = wb.sheets.filter(function (item) { return item.id !== sheet.id; });
    if (wb.activeSheetId === sheet.id) wb.activeSheetId = wb.sheets[0].id;
    persist();
    buildGrid();
    refreshAll();
  }

  function updateHistoryButtons() {
    const undoBtn = $('[data-action="undo"]', toolbar);
    const redoBtn = $('[data-action="redo"]', toolbar);
    if (undoBtn) undoBtn.disabled = !undoStack.length;
    if (redoBtn) redoBtn.disabled = !redoStack.length;
  }

  function refreshToolbar() {
    const s = activeStyle();
    const map = {
      bold: 'b', italic: 'i', underline: 'u', strike: 'strike',
      alignLeft: s.align === 'left', alignCenter: s.align === 'center', alignRight: s.align === 'right',
      wrap: s.wrap
    };
    $$('[data-style]', toolbar).forEach(function (btn) {
      const key = btn.dataset.style;
      btn.classList.toggle('active', !!map[key]);
    });
    $('#fontFamily').value = s.ff || 'Arial';
    $('#fontSize').value = String(s.fs || 10);
    updateHistoryButtons();
  }

  function refreshAll() {
    refreshValues();
    refreshSelection();
    refreshTabs();
    refreshToolbar();
    document.title = wb.title + ' - Google Sheets';
  }

  function setSelection(anchor, focus) {
    selection = { anchor: anchor, focus: focus };
    clampSelection();
    refreshSelection();
  }

  function scrollIntoView(r, c) {
    const td = cellNodes[r] && cellNodes[r][c];
    if (td) td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function move(dr, dc, extend) {
    const focus = selection.focus;
    const r = clamp(focus.r + dr, 0, ROWS - 1);
    const c = clamp(focus.c + dc, 0, COLS - 1);
    if (extend) selection.focus = { r: r, c: c };
    else selection = { anchor: { r: r, c: c }, focus: { r: r, c: c } };
    refreshSelection();
    scrollIntoView(r, c);
  }

  function setCellRaw(r, c, value) {
    const sheet = activeSheet();
    const key = cellKey(r, c);
    let cell = sheet.cells[key];
    if (!cell) {
      if (value === '') return;
      cell = { v: '', s: {} };
      sheet.cells[key] = cell;
    }
    cell.v = value;
    if (value === '' && (!cell.s || !Object.keys(cell.s).length)) delete sheet.cells[key];
  }

  function setCell(r, c, value) {
    pushUndo();
    setCellRaw(r, c, value);
    persist();
    refreshAll();
  }

  function clearSelection() {
    const rng = range();
    pushUndo();
    for (let r = rng.r1; r <= rng.r2; r++) {
      for (let c = rng.c1; c <= rng.c2; c++) setCellRaw(r, c, '');
    }
    persist();
    refreshAll();
  }

  function startCellEdit(r, c, initial) {
    if (editing) commitEditing();
    const td = cellNodes[r][c];
    const cell = getCell(r, c);
    const original = cell ? cell.v : '';
    const input = document.createElement('input');
    input.className = 'cell-edit';
    input.value = initial !== undefined ? initial : original;
    td.appendChild(input);
    editing = { r: r, c: c, input: input, original: original, source: 'cell', draft: input.value };
    input.focus();
    if (initial === undefined) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
    input.addEventListener('input', function () {
      editing.draft = input.value;
      formulaInput.value = input.value;
    });
    input.addEventListener('keydown', onEditKey);
    input.addEventListener('blur', function () {
      if (editing && editing.input === input) commitEditing();
    });
  }

  function onEditKey(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commitEditing();
      move(event.shiftKey ? -1 : 1, 0, false);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      commitEditing();
      move(0, event.shiftKey ? -1 : 1, false);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelEditing();
    }
  }

  function commitEditing() {
    if (!editing) return;
    const current = editing;
    editing = null;
    if (current.input) current.input.remove();
    const value = current.input ? current.input.value : current.draft;
    if (value !== current.original) setCell(current.r, current.c, value);
    else refreshAll();
    gridViewport.focus();
  }

  function cancelEditing() {
    if (!editing) return;
    const current = editing;
    editing = null;
    if (current.input) current.input.remove();
    refreshAll();
  }

  function copySelection(cut) {
    const rng = range();
    const matrix = [];
    for (let r = rng.r1; r <= rng.r2; r++) {
      const row = [];
      for (let c = rng.c1; c <= rng.c2; c++) row.push(rawAt(r, c));
      matrix.push(row);
    }
    clipboard = { matrix: matrix, cut: !!cut, range: rng };
    const text = matrix.map(function (row) { return row.join('\t'); }).join('\n');
    copyText(text);
    snackbar(cut ? 'Cut selection' : 'Copied selection');
  }

  function pasteMatrix(matrix, targetR, targetC) {
    pushUndo();
    const targetKeys = new Set();
    matrix.forEach(function (row, ri) {
      row.forEach(function (value, ci) {
        const r = targetR + ri;
        const c = targetC + ci;
        if (r < ROWS && c < COLS) {
          targetKeys.add(cellKey(r, c));
          setCellRaw(r, c, value);
        }
      });
    });
    if (clipboard && clipboard.cut) {
      const rng = clipboard.range;
      for (let r = rng.r1; r <= rng.r2; r++) {
        for (let c = rng.c1; c <= rng.c2; c++) {
          if (!targetKeys.has(cellKey(r, c))) setCellRaw(r, c, '');
        }
      }
      clipboard = null;
    }
    persist();
    refreshAll();
  }

  function pasteText(text) {
    if (!text) return;
    const rows = text.replace(/\r/g, '').split('\n');
    if (rows.length && rows[rows.length - 1] === '') rows.pop();
    const matrix = rows.map(function (line) { return line.split('\t'); });
    if (!matrix.length) return;
    pasteMatrix(matrix, selection.focus.r, selection.focus.c);
  }

  function applyStyle(prop, value) {
    pushUndo();
    const rng = range();
    for (let r = rng.r1; r <= rng.r2; r++) {
      for (let c = rng.c1; c <= rng.c2; c++) {
        const cell = ensureCell(r, c);
        if (value === undefined || value === null || value === false) delete cell.s[prop];
        else cell.s[prop] = value;
      }
    }
    persist();
    refreshAll();
  }

  function toggleStyle(prop) {
    const aliases = { bold: 'b', italic: 'i', underline: 'u' };
    const key = aliases[prop] || prop;
    const current = activeStyle()[key];
    applyStyle(key, !current);
  }

  function setNumberFormat(fmt) {
    pushUndo();
    const rng = range();
    for (let r = rng.r1; r <= rng.r2; r++) {
      for (let c = rng.c1; c <= rng.c2; c++) {
        const cell = ensureCell(r, c);
        if (fmt) cell.s.fmt = fmt;
        else delete cell.s.fmt;
      }
    }
    persist();
    refreshAll();
  }

  function adjustDecimals(delta) {
    pushUndo();
    const rng = range();
    for (let r = rng.r1; r <= rng.r2; r++) {
      for (let c = rng.c1; c <= rng.c2; c++) {
        const cell = ensureCell(r, c);
        const current = typeof cell.s.decimals === 'number' ? cell.s.decimals : 0;
        cell.s.decimals = clamp(current + delta, 0, 8);
      }
    }
    persist();
    refreshAll();
  }

  function clearFormatting() {
    pushUndo();
    const rng = range();
    for (let r = rng.r1; r <= rng.r2; r++) {
      for (let c = rng.c1; c <= rng.c2; c++) {
        const cell = getCell(r, c);
        if (cell) {
          cell.s = {};
          if (!cell.v) delete activeSheet().cells[cellKey(r, c)];
        }
      }
    }
    persist();
    refreshAll();
  }

  function shiftCells(axis, index, delta) {
    const sheet = activeSheet();
    const next = {};
    Object.keys(sheet.cells).forEach(function (key) {
      const ref = F.parseRef(key);
      if (!ref) return;
      let row = ref.row;
      let col = ref.col;
      if (axis === 'row' && row >= index) row += delta;
      if (axis === 'col' && col >= index) col += delta;
      if (row < 0 || col < 0 || row >= ROWS || col >= COLS) return;
      next[F.refName(row, col)] = sheet.cells[key];
    });
    sheet.cells = next;
  }

  function insertRow(where) {
    pushUndo();
    shiftCells('row', selection.focus.r + (where === 'below' ? 1 : 0), 1);
    persist();
    refreshAll();
  }

  function insertColumn(where) {
    pushUndo();
    shiftCells('col', selection.focus.c + (where === 'right' ? 1 : 0), 1);
    persist();
    refreshAll();
  }

  function deleteRow() {
    pushUndo();
    const index = selection.focus.r;
    const sheet = activeSheet();
    const next = {};
    Object.keys(sheet.cells).forEach(function (key) {
      const ref = F.parseRef(key);
      if (!ref || ref.row === index) return;
      next[F.refName(ref.row > index ? ref.row - 1 : ref.row, ref.col)] = sheet.cells[key];
    });
    sheet.cells = next;
    persist();
    refreshAll();
  }

  function deleteColumn() {
    pushUndo();
    const index = selection.focus.c;
    const sheet = activeSheet();
    const next = {};
    Object.keys(sheet.cells).forEach(function (key) {
      const ref = F.parseRef(key);
      if (!ref || ref.col === index) return;
      next[F.refName(ref.row, ref.col > index ? ref.col - 1 : ref.col)] = sheet.cells[key];
    });
    sheet.cells = next;
    persist();
    refreshAll();
  }

  function sortRange(direction) {
    const rng = range();
    const rows = [];
    for (let r = rng.r1; r <= rng.r2; r++) {
      const line = [];
      for (let c = rng.c1; c <= rng.c2; c++) line.push(getCell(r, c) ? JSON.parse(JSON.stringify(getCell(r, c))) : null);
      rows.push(line);
    }
    rows.sort(function (a, b) {
      const av = a[0] ? a[0].v : '';
      const bv = b[0] ? b[0].v : '';
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return direction === 'desc' ? -cmp : cmp;
    });
    pushUndo();
    const sheet = activeSheet();
    rows.forEach(function (line, ri) {
      line.forEach(function (cell, ci) {
        const key = cellKey(rng.r1 + ri, rng.c1 + ci);
        if (cell) sheet.cells[key] = cell;
        else delete sheet.cells[key];
      });
    });
    persist();
    refreshAll();
  }

  function download(name, content, type) {
    const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function downloadCSV() {
    const sheet = activeSheet();
    const lines = [];
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      let last = -1;
      for (let c = 0; c < COLS; c++) if (rawAt(r, c) !== '') last = c;
      if (last < 0) continue;
      for (let c = 0; c <= last; c++) {
        const value = String(rawAt(r, c));
        row.push(/[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value);
      }
      lines.push(row.join(','));
    }
    download(sheet.name + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
  }

  function downloadJSON() {
    download('spreadsheet.json', JSON.stringify(wb, null, 2), 'application/json');
  }

  function shareDialog() {
    const body = document.createElement('div');
    body.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:12px">' +
      '<input class="text-input" id="shareEmail" placeholder="Add people and groups" style="flex:1">' +
      '<select class="select-input" id="shareRole" style="width:140px"><option>Editor</option><option>Viewer</option><option>Commenter</option></select>' +
      '</div><div id="sharePeople" style="display:flex;flex-direction:column;gap:8px"></div>';
    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.gap = '8px';
    footer.style.alignItems = 'center';
    footer.style.width = '100%';
    const copy = document.createElement('button');
    copy.className = 'text-btn';
    copy.innerHTML = icon('link', 'icon-sm') + ' Copy link';
    const done = document.createElement('button');
    done.className = 'primary-btn';
    done.textContent = 'Done';
    footer.appendChild(copy);
    footer.appendChild(done);
    const dialog = modal({ title: 'Share "' + wb.title + '"', body: body, footer: footer });
    const people = body.querySelector('#sharePeople');
    function addPerson(name, role) {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '10px';
      row.innerHTML = '<span class="avatar" style="background:#188038">' + escapeHtml((name || 'C').charAt(0).toUpperCase()) + '</span>' +
        '<div style="flex:1"><div style="font-size:13px">' + escapeHtml(name) + '</div><div class="helper">' + escapeHtml(role) + '</div></div>';
      people.appendChild(row);
    }
    addPerson('Cup of Code (you)', 'Owner');
    body.querySelector('#shareEmail').addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && event.target.value.trim()) {
        addPerson(event.target.value.trim(), body.querySelector('#shareRole').value);
        event.target.value = '';
      }
    });
    copy.addEventListener('click', function () {
      copyText(location.href);
      snackbar('Link copied');
    });
    done.addEventListener('click', dialog.close);
  }

  function shortcutsDialog() {
    const rows = [
      ['Arrows', 'Move selection'],
      ['Shift + Arrows', 'Extend selection'],
      ['Ctrl + C / X / V', 'Copy / cut / paste'],
      ['Ctrl + Z / Y', 'Undo / redo'],
      ['Ctrl + B / I / U', 'Bold / italic / underline'],
      ['Ctrl + A', 'Select all'],
      ['Enter / Tab', 'Move down / right'],
      ['F2 or double-click', 'Edit cell'],
      ['Delete', 'Clear selected cells'],
      ['Escape', 'Cancel edit']
    ];
    const body = '<table style="width:100%;border-collapse:collapse;font-size:13px">' + rows.map(function (row) {
      return '<tr><td style="padding:7px 0;color:#5f6368;white-space:nowrap">' + escapeHtml(row[0]) + '</td><td style="padding:7px 0 7px 24px">' + escapeHtml(row[1]) + '</td></tr>';
    }).join('') + '</table>';
    modal({ title: 'Keyboard shortcuts', body: body, width: 520 });
  }

  function aboutDialog() {
    modal({
      title: 'About this clone',
      body: '<p class="helper" style="font-size:14px;color:#202124;line-height:1.6">A functional recreation of the Google Sheets interface built with plain HTML, CSS and JavaScript. Data is stored locally in your browser. Formulas are evaluated by a small in-house parser, not by Google.</p>',
      width: 480
    });
  }

  function newSpreadsheet() {
    S.confirmDialog('Create new spreadsheet', 'Your current spreadsheet is saved locally. Create a new one?', 'Create', function () {
      pushUndo();
      wb = makeWorkbook();
      selection = { anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } };
      docTitle.value = wb.title;
      persist();
      buildGrid();
      refreshAll();
    });
  }

  function makeCopy() {
    pushUndo();
    wb = JSON.parse(JSON.stringify(wb));
    wb.title = wb.title + ' copy';
    wb.sheets.forEach(function (sheet) { sheet.id = uid(); });
    wb.activeSheetId = wb.sheets[0].id;
    docTitle.value = wb.title;
    persist();
    buildGrid();
    refreshAll();
  }

  function openColorMenu(anchor, prop) {
    const colors = ['#000000', '#434343', '#666666', '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8',
      '#0000ff', '#9900ff', '#ff00ff', '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8',
      '#cfe2f3', '#d9d2e9', '#ead1dc', '#ffffff'];
    const items = [{ label: 'None', swatch: 'transparent', action: function () { applyStyle(prop, undefined); } }, 'separator'];
    colors.forEach(function (color) {
      items.push({ label: color.toUpperCase(), swatch: color, action: function () { applyStyle(prop, color); } });
    });
    openMenu(anchor, items);
  }

  const MENUS = {
    file: function () {
      return [
        { label: 'New', shortcut: 'Ctrl+Alt+N', action: newSpreadsheet },
        { label: 'Make a copy', action: makeCopy },
        'separator',
        { label: 'Share', icon: 'share', action: shareDialog },
        'separator',
        { label: 'Download as CSV', icon: 'download', action: downloadCSV },
        { label: 'Download as JSON', icon: 'download', action: downloadJSON },
        'separator',
        { label: 'Print', shortcut: 'Ctrl+P', action: function () { window.print(); } }
      ];
    },
    edit: function () {
      return [
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !undoStack.length, action: undo },
        { label: 'Redo', shortcut: 'Ctrl+Y', disabled: !redoStack.length, action: redo },
        'separator',
        { label: 'Cut', shortcut: 'Ctrl+X', action: function () { copySelection(true); } },
        { label: 'Copy', shortcut: 'Ctrl+C', action: function () { copySelection(false); } },
        { label: 'Paste', shortcut: 'Ctrl+V', action: async function () {
          try { pasteText(await navigator.clipboard.readText()); }
          catch (err) { snackbar('Use Ctrl+V to paste'); }
        } },
        { label: 'Delete values', shortcut: 'Delete', action: clearSelection },
        'separator',
        { label: 'Select all', shortcut: 'Ctrl+A', action: selectAll },
        { label: 'Find and replace', disabled: true }
      ];
    },
    view: function () {
      const formulaVisible = !$('.formula-bar').classList.contains('hidden');
      const gridlines = !gridViewport.classList.contains('no-gridlines');
      return [
        { label: 'Show formula bar', checked: formulaVisible, action: function () { $('.formula-bar').classList.toggle('hidden'); } },
        { label: 'Show gridlines', checked: gridlines, action: function () { gridViewport.classList.toggle('no-gridlines'); } },
        'separator',
        { label: 'Full screen', action: function () { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); else document.exitFullscreen && document.exitFullscreen(); } }
      ];
    },
    insert: function () {
      return [
        { label: 'Row above', action: function () { insertRow('above'); } },
        { label: 'Row below', action: function () { insertRow('below'); } },
        { label: 'Column left', action: function () { insertColumn('left'); } },
        { label: 'Column right', action: function () { insertColumn('right'); } },
        'separator',
        { label: 'New sheet', icon: 'add', action: addSheet },
        'separator',
        { label: 'Function', icon: 'functions', action: insertFunction }
      ];
    },
    format: function () {
      const s = activeStyle();
      return [
        { label: 'Bold', shortcut: 'Ctrl+B', checked: !!s.b, action: function () { toggleStyle('b'); } },
        { label: 'Italic', shortcut: 'Ctrl+I', checked: !!s.i, action: function () { toggleStyle('i'); } },
        { label: 'Underline', shortcut: 'Ctrl+U', checked: !!s.u, action: function () { toggleStyle('u'); } },
        { label: 'Strikethrough', checked: !!s.strike, action: function () { toggleStyle('strike'); } },
        'separator',
        { label: 'Number', checked: s.fmt === 'number', action: function () { setNumberFormat('number'); } },
        { label: 'Currency', checked: s.fmt === 'currency', action: function () { setNumberFormat('currency'); } },
        { label: 'Percent', checked: s.fmt === 'percent', action: function () { setNumberFormat('percent'); } },
        { label: 'Plain text', checked: !s.fmt, action: function () { setNumberFormat(null); } },
        'separator',
        { label: 'Align left', checked: s.align === 'left', action: function () { applyStyle('align', 'left'); } },
        { label: 'Align center', checked: s.align === 'center', action: function () { applyStyle('align', 'center'); } },
        { label: 'Align right', checked: s.align === 'right', action: function () { applyStyle('align', 'right'); } },
        'separator',
        { label: 'Clear formatting', action: clearFormatting }
      ];
    },
    data: function () {
      return [
        { label: 'Sort range A → Z', icon: 'sort', action: function () { sortRange('asc'); } },
        { label: 'Sort range Z → A', icon: 'sort', action: function () { sortRange('desc'); } },
        'separator',
        { label: 'Create a filter', disabled: true },
        { label: 'Pivot table', disabled: true }
      ];
    },
    tools: function () {
      return [
        { label: 'Clear all formatting', action: clearFormatting },
        { label: 'Spell check', disabled: true },
        { label: 'Notification settings', disabled: true }
      ];
    },
    extensions: function () {
      return [
        { label: 'Apps Script', icon: 'code', action: function () { window.location.href = 'apps-script.html'; } },
        'separator',
        { label: 'Add-ons', disabled: true },
        { label: 'Macros', disabled: true }
      ];
    },
    help: function () {
      return [
        { label: 'Keyboard shortcuts', shortcut: 'Ctrl+/', action: shortcutsDialog },
        { label: 'About this clone', icon: 'info', action: aboutDialog },
        'separator',
        { label: 'Report a problem', disabled: true }
      ];
    }
  };

  function nextSheetName() {
    let n = wb.sheets.length + 1;
    let name = 'Sheet' + n;
    const names = new Set(wb.sheets.map(function (sheet) { return sheet.name; }));
    while (names.has(name)) { n++; name = 'Sheet' + n; }
    return name;
  }

  function addSheet() {
    pushUndo();
    const sheet = makeSheet(nextSheetName());
    wb.sheets.push(sheet);
    wb.activeSheetId = sheet.id;
    selection = { anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } };
    persist();
    buildGrid();
    refreshAll();
  }

  function selectAll() {
    selection = { anchor: { r: ROWS - 1, c: COLS - 1 }, focus: { r: 0, c: 0 } };
    refreshSelection();
  }

  function insertFunction() {
    formulaInput.focus();
    if (!formulaInput.value) formulaInput.value = '=';
    formulaInput.value = formulaInput.value + 'SUM(';
    formulaInput.setSelectionRange(formulaInput.value.length, formulaInput.value.length);
    formulaInput.dispatchEvent(new Event('input'));
  }

  // Grid mouse interactions
  gridTable.addEventListener('mousedown', function (event) {
    const header = event.target.closest('th');
    if (header) {
      event.preventDefault();
      if (editing) commitEditing();
      gridViewport.focus();
      if (header.classList.contains('corner')) {
        selectAll();
        return;
      }
      if (header.dataset.c != null) {
        const c = Number(header.dataset.c);
        if (event.shiftKey) selection.focus = { r: 0, c: c };
        else selection = { anchor: { r: ROWS - 1, c: c }, focus: { r: 0, c: c } };
        refreshSelection();
        return;
      }
      if (header.dataset.r != null) {
        const r = Number(header.dataset.r);
        if (event.shiftKey) selection.focus = { r: r, c: 0 };
        else selection = { anchor: { r: r, c: COLS - 1 }, focus: { r: r, c: 0 } };
        refreshSelection();
        return;
      }
    }
    const td = event.target.closest('td.cell');
    if (!td) return;
    if (editing) commitEditing();
    const r = Number(td.dataset.r);
    const c = Number(td.dataset.c);
    if (event.shiftKey) selection.focus = { r: r, c: c };
    else selection = { anchor: { r: r, c: c }, focus: { r: r, c: c } };
    dragging = true;
    gridViewport.focus();
    refreshSelection();
    if (paintStyle) {
      const source = paintStyle;
      paintStyle = null;
      pushUndo();
      const rng = range();
      for (let pr = rng.r1; pr <= rng.r2; pr++) {
        for (let pc = rng.c1; pc <= rng.c2; pc++) {
          ensureCell(pr, pc).s = JSON.parse(JSON.stringify(source));
        }
      }
      persist();
      refreshAll();
    }
    event.preventDefault();
  });

  gridTable.addEventListener('mouseover', function (event) {
    if (!dragging) return;
    const td = event.target.closest('td.cell');
    if (!td) return;
    const r = Number(td.dataset.r);
    const c = Number(td.dataset.c);
    if (selection.focus.r === r && selection.focus.c === c) return;
    selection.focus = { r: r, c: c };
    refreshSelection();
  });

  document.addEventListener('mouseup', function () { dragging = false; });

  gridTable.addEventListener('dblclick', function (event) {
    const td = event.target.closest('td.cell');
    if (!td) return;
    startCellEdit(Number(td.dataset.r), Number(td.dataset.c));
  });

  gridTable.addEventListener('contextmenu', function (event) {
    const td = event.target.closest('td.cell');
    if (!td) return;
    event.preventDefault();
    const r = Number(td.dataset.r);
    const c = Number(td.dataset.c);
    if (!(r >= range().r1 && r <= range().r2 && c >= range().c1 && c <= range().c2)) {
      selection = { anchor: { r: r, c: c }, focus: { r: r, c: c } };
      refreshSelection();
    }
    openMenu(td, [
      { label: 'Cut', icon: 'content_copy', action: function () { copySelection(true); } },
      { label: 'Copy', icon: 'content_copy', action: function () { copySelection(false); } },
      { label: 'Paste', action: async function () {
        try { pasteText(await navigator.clipboard.readText()); } catch (err) { snackbar('Use Ctrl+V to paste'); }
      } },
      'separator',
      { label: 'Insert row above', action: function () { insertRow('above'); } },
      { label: 'Insert row below', action: function () { insertRow('below'); } },
      { label: 'Insert column left', action: function () { insertColumn('left'); } },
      { label: 'Insert column right', action: function () { insertColumn('right'); } },
      'separator',
      { label: 'Delete row', icon: 'delete', action: deleteRow },
      { label: 'Delete column', icon: 'delete', action: deleteColumn },
      { label: 'Clear contents', action: clearSelection }
    ]);
  });

  // Keyboard
  gridViewport.addEventListener('keydown', function (event) {
    if (editing || (event.target !== gridViewport && event.target.closest('input, textarea'))) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    if (mod) {
      const lower = key.toLowerCase();
      if (lower === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if (lower === 'y') { event.preventDefault(); redo(); return; }
      if (lower === 'c') { event.preventDefault(); copySelection(false); return; }
      if (lower === 'x') { event.preventDefault(); copySelection(true); return; }
      if (lower === 'a') { event.preventDefault(); selectAll(); return; }
      if (lower === 'b') { event.preventDefault(); toggleStyle('b'); return; }
      if (lower === 'i') { event.preventDefault(); toggleStyle('i'); return; }
      if (lower === 'u') { event.preventDefault(); toggleStyle('u'); return; }
      return;
    }
    switch (key) {
      case 'ArrowUp': event.preventDefault(); move(-1, 0, event.shiftKey); return;
      case 'ArrowDown': event.preventDefault(); move(1, 0, event.shiftKey); return;
      case 'ArrowLeft': event.preventDefault(); move(0, -1, event.shiftKey); return;
      case 'ArrowRight': event.preventDefault(); move(0, 1, event.shiftKey); return;
      case 'Enter': event.preventDefault(); move(event.shiftKey ? -1 : 1, 0, false); return;
      case 'Tab': event.preventDefault(); move(0, event.shiftKey ? -1 : 1, false); return;
      case 'Home': event.preventDefault(); setSelection({ r: selection.focus.r, c: 0 }, { r: selection.focus.r, c: 0 }); return;
      case 'End': event.preventDefault(); setSelection({ r: selection.focus.r, c: COLS - 1 }, { r: selection.focus.r, c: COLS - 1 }); return;
      case 'PageUp': event.preventDefault(); move(-15, 0, event.shiftKey); return;
      case 'PageDown': event.preventDefault(); move(15, 0, event.shiftKey); return;
      case 'Delete':
      case 'Backspace': event.preventDefault(); clearSelection(); return;
      case 'F2': event.preventDefault(); startCellEdit(selection.focus.r, selection.focus.c); return;
      case 'Escape': event.preventDefault(); return;
    }
    if (key.length === 1 && !event.altKey) {
      event.preventDefault();
      startCellEdit(selection.focus.r, selection.focus.c, key);
    }
  });

  gridViewport.addEventListener('paste', function (event) {
    if (editing) return;
    event.preventDefault();
    pasteText(event.clipboardData.getData('text/plain'));
  });

  // Formula bar and name box
  nameBox.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      const text = nameBox.value.trim().toUpperCase();
      const parts = text.split(':');
      const start = F.parseRef(parts[0]);
      const end = parts[1] ? F.parseRef(parts[1]) : start;
      if (start && end) {
        setSelection({ r: start.row, c: start.col }, { r: end.row, c: end.col });
        scrollIntoView(end.row, end.col);
      } else {
        refreshSelection();
      }
      gridViewport.focus();
    } else if (event.key === 'Escape') {
      refreshSelection();
      gridViewport.focus();
    }
  });

  function ensureBarEditing() {
    if (editing && editing.source === 'bar') return;
    const value = formulaInput.value;
    if (editing) commitEditing();
    editing = { r: selection.focus.r, c: selection.focus.c, original: activeRaw(), source: 'bar', draft: value };
  }

  formulaInput.addEventListener('focus', ensureBarEditing);
  formulaInput.addEventListener('input', function () {
    ensureBarEditing();
    editing.draft = formulaInput.value;
    const td = cellNodes[editing.r][editing.c];
    td.textContent = formulaInput.value;
    td.classList.add('draft');
  });
  formulaInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      ensureBarEditing();
      commitEditing();
      gridViewport.focus();
      move(1, 0, false);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
      gridViewport.focus();
    }
  });
  formulaInput.addEventListener('blur', function () {
    if (editing && editing.source === 'bar') commitEditing();
  });

  // Menubar
  menubar.addEventListener('click', function (event) {
    const btn = event.target.closest('[data-menu]');
    if (!btn) return;
    openMenu(btn, MENUS[btn.dataset.menu]());
  });

  $('#shortcutsBtn').addEventListener('click', shortcutsDialog);
  $('#debugBtn').addEventListener('click', function () {
    modal({ title: 'Debug state', body: '<pre style="font:12px/1.5 var(--mono);white-space:pre-wrap;max-height:420px;overflow:auto">' + escapeHtml(JSON.stringify({ selection: selection, workbook: wb }, null, 2)) + '</pre>', width: 640 });
  });

  // Toolbar
  toolbar.addEventListener('click', function (event) {
    const btn = event.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    const style = btn.dataset.style;
    if (style) {
      const map = { alignLeft: ['align', 'left'], alignCenter: ['align', 'center'], alignRight: ['align', 'right'] };
      if (map[style]) applyStyle(map[style][0], map[style][1]);
      else if (style === 'wrap') toggleStyle('wrap');
      else toggleStyle(style);
      return;
    }
    switch (action) {
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'print': window.print(); break;
      case 'paint': paintStyle = JSON.parse(JSON.stringify(activeStyle())); snackbar('Paint format: select a cell'); break;
      case 'textColor': openColorMenu(btn, 'color'); break;
      case 'fillColor': openColorMenu(btn, 'bg'); break;
      case 'border': openMenu(btn, [
        { label: 'All borders', action: function () { applyStyle('border', 'all'); } },
        { label: 'Outer borders', action: function () { applyStyle('border', 'outer'); } },
        { label: 'Bottom border', action: function () { applyStyle('border', 'bottom'); } },
        'separator',
        { label: 'Clear borders', action: function () { applyStyle('border', undefined); } }
      ]); break;
      case 'merge': snackbar('Merging cells is not available in this clone'); break;
      case 'currency': setNumberFormat('currency'); break;
      case 'percent': setNumberFormat('percent'); break;
      case 'decimalsDown': adjustDecimals(-1); break;
      case 'decimalsUp': adjustDecimals(1); break;
      case 'function': insertFunction(); break;
    }
  });

  $('#fontFamily').addEventListener('change', function (event) { applyStyle('ff', event.target.value); });
  $('#fontSize').addEventListener('change', function (event) { applyStyle('fs', Number(event.target.value)); });

  $('#addSheetBtn').addEventListener('click', addSheet);
  $('#shareBtn').addEventListener('click', shareDialog);
  $('#geminiBtn').addEventListener('click', function () { snackbar('Gemini is not available in this clone'); });
  $('#fxBtn').addEventListener('click', insertFunction);
  $('#starBtn').addEventListener('click', function () { this.classList.toggle('active'); });

  docTitle.addEventListener('input', function () {
    wb.title = docTitle.value || 'Untitled spreadsheet';
    document.title = wb.title + ' - Google Sheets';
    persist();
  });

  window.addEventListener('beforeunload', function () { store.set(STORAGE_KEY, wb); });

  // Boot
  if (wb.title) docTitle.value = wb.title;
  buildGrid();
  refreshAll();
  gridViewport.focus();
})();
