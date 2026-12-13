(function () {
  'use strict';

  const S = window.COCShared;
  const { store, debounce, escapeHtml, icon, openMenu, modal, snackbar, uid, copyText, confirmDialog } = S;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const STORAGE_KEY = 'appsScript.project.v1';

  const DEFAULT_CODE = [
    'function myFunction() {',
    "  const message = 'Hello from Apps Script!';",
    '  Logger.log(message);',
    '  return message;',
    '}',
    '',
    'myFunction();',
    ''
  ].join('\n');

  const DEFAULT_HTML = [
    '<!DOCTYPE html>',
    '<html>',
    '  <head>',
    '    <base target="_top">',
    '  </head>',
    '  <body>',
    '    <h1>Hello from Apps Script</h1>',
    '  </body>',
    '</html>',
    ''
  ].join('\n');

  function defaultState() {
    return {
      projectName: 'Untitled project',
      scriptId: '1kzEnh_' + Math.random().toString(36).slice(2, 14),
      files: [
        { id: 'file-code', name: 'Code.gs', type: 'gs', content: DEFAULT_CODE },
        { id: 'file-index', name: 'index.html', type: 'html', content: DEFAULT_HTML }
      ],
      activeFileId: 'file-code',
      deployments: [],
      executions: [],
      triggers: [],
      history: [],
      timezone: '(GMT+09:00) Korean Standard Time – Seoul',
      dismissedGettingStarted: false,
      lastSavedAt: Date.now(),
      createdAt: Date.now(),
      lastModifiedAt: Date.now(),
      lastRunAt: null,
      starred: false,
      containerName: 'Untitled spreadsheet',
      logExceptions: false,
      v8Runtime: true,
      showManifest: false,
      scriptProperties: [],
      gcpProjectNumber: '123456789012',
      realtimeExecutions: false
    };
  }

  let state = store.get(STORAGE_KEY, null);
  if (!state || !Array.isArray(state.files) || !state.files.length) state = defaultState();
  const defaults = defaultState();
  Object.keys(defaults).forEach(function (key) {
    if (state[key] === undefined) state[key] = defaults[key];
  });
  state.files.forEach(function (file) {
    if (!file.id) file.id = uid();
    if (!file.type) file.type = /\.html$/i.test(file.name) ? 'html' : /\.json$/i.test(file.name) ? 'json' : 'gs';
    if (typeof file.content !== 'string') file.content = '';
  });
  if (!state.files.some(function (file) { return file.id === state.activeFileId; })) state.activeFileId = state.files[0].id;

  const fileList = $('#fileList');
  const codeInput = $('#codeInput');
  const highlight = $('#highlight');
  const lineNumbers = $('#lineNumbers');
  const codeFileLabel = $('#codeFileLabel');
  const logBody = $('#logBody');
  const executionLog = $('#executionLog');
  const logStatus = $('#logStatus');

  let currentView = 'editor';
  let runFrame = null;
  let runTimeout = null;
  let runStart = 0;
  let runLogs = [];
  let overviewTab = 'all';
  const executionFilters = { deployment: 'All', fn: 'All', type: 'All', start: 'All', duration: 'All', status: 'All' };
  const triggerFilters = { ownedBy: 'All', lastRun: 'All', deployment: 'All', event: 'All', fn: 'All', errorRate: 'All' };
  const TIMEZONES = [
    '(GMT-08:00) Los Angeles',
    '(GMT-05:00) New York',
    '(GMT+00:00) London',
    '(GMT+07:00) Jakarta',
    '(GMT+09:00) Korean Standard Time – Seoul',
    '(GMT+09:00) Tokyo'
  ];

  function activeFile() {
    return state.files.find(function (file) { return file.id === state.activeFileId; }) || state.files[0];
  }

  function setSaveStatus(saving) {
    const el = $('#saveStatus');
    el.classList.toggle('saving', !!saving);
    el.querySelector('.save-icon').innerHTML = saving ? '<span class="spinner"></span>' : icon('cloud_done', 'icon-sm');
    el.querySelector('.save-text').textContent = saving ? 'Saving…' : 'Changes saved to Drive';
  }

  const persist = debounce(function () {
    state.lastSavedAt = Date.now();
    state.lastModifiedAt = Date.now();
    store.set(STORAGE_KEY, state);
    setSaveStatus(false);
  }, 500);

  function queueSave() {
    setSaveStatus(true);
    persist();
  }

  function saveNow() {
    state.lastSavedAt = Date.now();
    state.lastModifiedAt = Date.now();
    store.set(STORAGE_KEY, state);
    setSaveStatus(false);
  }

  function renderHeader() {
    $('#projectNameBtn').textContent = state.projectName;
    document.title = state.projectName + ' - Project Editor - Apps Script';
  }

  function fileIcon(type) {
    if (type === 'html') return 'html';
    if (type === 'json') return 'json';
    return 'code';
  }

  function renderFiles() {
    fileList.innerHTML = '';
    state.files.forEach(function (file) {
      const row = document.createElement('div');
      row.className = 'file-item' + (file.id === state.activeFileId ? ' active' : '');
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.setAttribute('aria-label', 'Open ' + file.name);
      row.innerHTML = '<span class="file-icon">' + icon(fileIcon(file.type), 'icon-sm') + '</span>' +
        '<span class="file-name">' + escapeHtml(file.name) + '</span>' +
        '<span class="file-more" aria-hidden="true">' + icon('more_vert', 'icon-sm') + '</span>';
      row.addEventListener('click', function () { selectFile(file.id); });
      row.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectFile(file.id);
        } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          openFileMenu(file, row);
        }
      });
      row.addEventListener('contextmenu', function (event) {
        event.preventDefault();
        openFileMenu(file, row);
      });
      row.querySelector('.file-more').addEventListener('click', function (event) {
        event.stopPropagation();
        openFileMenu(file, event.currentTarget);
      });
      fileList.appendChild(row);
    });
  }

  function selectFile(id) {
    if (state.activeFileId === id) return;
    state.activeFileId = id;
    saveNow();
    renderFiles();
    loadEditor();
  }

  function loadEditor() {
    const file = activeFile();
    codeInput.value = file.content;
    codeFileLabel.textContent = file.name;
    updateHighlight();
    updateLineNumbers();
    codeInput.scrollTop = 0;
    codeInput.scrollLeft = 0;
    syncScroll();
  }

  function escapeCode(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlightJS(code) {
    let out = escapeCode(code);
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|try|catch|finally|throw|typeof|instanceof|this|true|false|null|undefined|async|await|of|in|delete|void|yield)\b|\b(\d+(?:\.\d+)?)\b/g;
    return out.replace(re, function (match, comment, string, keyword, number) {
      if (comment) return '<span class="tok-com">' + comment + '</span>';
      if (string) return '<span class="tok-str">' + string + '</span>';
      if (keyword) return '<span class="tok-kw">' + keyword + '</span>';
      if (number) return '<span class="tok-num">' + number + '</span>';
      return match;
    });
  }

  function highlightHTML(code) {
    let out = escapeCode(code);
    out = out.replace(/(&lt;!--[\s\S]*?--&gt;)|("[^"]*"|'[^']*')|(&lt;\/?)([a-zA-Z][\w-]*)|(&gt;)/g,
      function (match, comment, string, open, tag, close) {
        if (comment) return '<span class="tok-com">' + comment + '</span>';
        if (string) return '<span class="tok-str">' + string + '</span>';
        if (open) return '<span class="tok-tag">' + open + tag + '</span>';
        if (close) return '<span class="tok-tag">' + close + '</span>';
        return match;
      });
    return out;
  }

  function updateHighlight() {
    const file = activeFile();
    const code = codeInput.value;
    highlight.innerHTML = file.type === 'html' ? highlightHTML(code) : highlightJS(code);
  }

  function updateLineNumbers() {
    const count = codeInput.value.split('\n').length;
    let html = '';
    for (let i = 1; i <= count; i++) html += '<div>' + i + '</div>';
    lineNumbers.innerHTML = html;
  }

  function syncScroll() {
    highlight.scrollTop = codeInput.scrollTop;
    highlight.scrollLeft = codeInput.scrollLeft;
    lineNumbers.scrollTop = codeInput.scrollTop;
  }

  codeInput.addEventListener('input', function () {
    activeFile().content = codeInput.value;
    updateHighlight();
    updateLineNumbers();
    queueSave();
  });

  codeInput.addEventListener('scroll', syncScroll);

  codeInput.addEventListener('keydown', function (event) {
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = codeInput.selectionStart;
      const end = codeInput.selectionEnd;
      codeInput.setRangeText('  ', start, end, 'end');
      codeInput.dispatchEvent(new Event('input'));
      return;
    }
    if (event.key === 'Enter') {
      const start = codeInput.selectionStart;
      const before = codeInput.value.slice(0, start);
      const line = before.split('\n').pop();
      const indent = (line.match(/^\s*/) || [''])[0];
      const extra = /[{\[>]\s*$/.test(line) ? '  ' : '';
      event.preventDefault();
      codeInput.setRangeText('\n' + indent + extra, start, codeInput.selectionEnd, 'end');
      codeInput.dispatchEvent(new Event('input'));
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      manualSave();
    }
  });

  function openFileMenu(file, anchor) {
    openMenu(anchor, [
      { label: 'Rename', icon: 'edit', action: function () { renameFile(file); } },
      { label: 'Duplicate', icon: 'content_copy', action: function () { duplicateFile(file); } },
      'separator',
      { label: 'Delete', icon: 'delete', disabled: state.files.length === 1, action: function () { deleteFile(file); } }
    ]);
  }

  function renameFile(file) {
    const body = document.createElement('div');
    body.innerHTML = '<div class="field"><label for="fileNameInput">File name</label><input class="text-input" id="fileNameInput" value="' + escapeHtml(file.name) + '"></div>';
    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.gap = '8px';
    const cancel = document.createElement('button');
    cancel.className = 'text-btn';
    cancel.textContent = 'Cancel';
    const save = document.createElement('button');
    save.className = 'primary-btn';
    save.textContent = 'Save';
    footer.appendChild(cancel);
    footer.appendChild(save);
    const dialog = modal({ title: 'Rename file', body: body, footer: footer, width: 420 });
    const input = body.querySelector('#fileNameInput');
    input.focus();
    input.select();
    cancel.addEventListener('click', dialog.close);
    save.addEventListener('click', function () {
      const value = input.value.trim();
      if (!value) return;
      file.name = value;
      file.type = /\.html$/i.test(value) ? 'html' : /\.json$/i.test(value) ? 'json' : 'gs';
      saveNow();
      renderFiles();
      loadEditor();
      dialog.close();
    });
  }

  function duplicateFile(file) {
    const copy = JSON.parse(JSON.stringify(file));
    copy.id = uid();
    copy.name = file.name.replace(/(\.[^.]+)$/, ' copy$1');
    state.files.splice(state.files.indexOf(file) + 1, 0, copy);
    state.activeFileId = copy.id;
    saveNow();
    renderFiles();
    loadEditor();
  }

  function deleteFile(file) {
    if (state.files.length === 1) return;
    confirmDialog('Delete file', 'Delete "' + file.name + '"? This cannot be undone.', 'Delete', function () {
      state.files = state.files.filter(function (item) { return item.id !== file.id; });
      if (state.activeFileId === file.id) state.activeFileId = state.files[0].id;
      saveNow();
      renderFiles();
      loadEditor();
    });
  }

  function createFile(type) {
    const ext = type === 'html' ? 'html' : type === 'json' ? 'json' : 'gs';
    let name = 'Untitled.' + ext;
    let counter = 2;
    while (state.files.some(function (file) { return file.name === name; })) {
      name = 'Untitled' + counter + '.' + ext;
      counter++;
    }
    const file = {
      id: uid(),
      name: name,
      type: ext,
      content: type === 'html' ? '<!DOCTYPE html>\n<html>\n  <body>\n\n  </body>\n</html>\n' : type === 'json' ? '{\n  \n}\n' : 'function myFunction() {\n  \n}\n'
    };
    state.files.push(file);
    state.activeFileId = file.id;
    saveNow();
    renderFiles();
    loadEditor();
  }

  function sortFiles() {
    state.files.sort(function (a, b) { return a.name.localeCompare(b.name); });
    saveNow();
    renderFiles();
  }

  // Execution
  function appendLog(level, message, time) {
    const empty = $('.log-empty', logBody);
    if (empty) empty.remove();
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    entry.innerHTML = '<span class="log-time">' + escapeHtml(time || new Date().toLocaleTimeString([], { hour12: false })) + '</span>' +
      '<span class="log-level ' + escapeHtml(level) + '">' + escapeHtml(level) + '</span>' +
      '<span class="log-msg">' + escapeHtml(message) + '</span>';
    logBody.appendChild(entry);
    logBody.scrollTop = logBody.scrollHeight;
  }

  function clearLog() {
    logBody.innerHTML = '<div class="log-empty">Logs from your execution will appear here.</div>';
    logStatus.textContent = '';
  }

  function openLog(open) {
    executionLog.classList.toggle('hidden', !open);
  }

  function currentScript() {
    const file = state.files.find(function (item) { return item.type === 'gs'; });
    return file ? file.content : '';
  }

  function buildSandbox() {
    const lines = [
      '<!DOCTYPE html><html><body><script>',
      'const fmt = function (v) { if (typeof v === "string") return v; try { return JSON.stringify(v); } catch (e) { return String(v); } };',
      'const Logger = { log: function () { console.log.apply(console, arguments); } };',
      '["log", "info", "warn", "error"].forEach(function (level) {',
      '  const original = console[level] ? console[level].bind(console) : function () {};',
      '  console[level] = function () {',
      '    const args = Array.prototype.slice.call(arguments).map(fmt);',
      '    parent.postMessage({ __as: true, type: "log", level: level === "log" ? "info" : level, args: args }, "*");',
      '    original.apply(null, arguments);',
      '  };',
      '});',
      'window.addEventListener("error", function (e) { parent.postMessage({ __as: true, type: "log", level: "error", args: [e.message + " (line " + e.lineno + ")"] }, "*"); });',
      'window.addEventListener("message", function (e) {',
      '  if (!e.data || e.data.__asRun !== true) return;',
      '  try {',
      '    const fn = new Function(e.data.code);',
      '    const result = fn();',
      '    parent.postMessage({ __as: true, type: "done", ok: true, result: fmt(result) }, "*");',
      '  } catch (err) {',
      '    parent.postMessage({ __as: true, type: "log", level: "error", args: [String(err && err.stack || err)] }, "*");',
      '    parent.postMessage({ __as: true, type: "done", ok: false }, "*");',
      '  }',
      '});',
      'parent.postMessage({ __as: true, type: "ready" }, "*");',
      '<\/script></body></html>'
    ];
    return lines.join('\n');
  }

  function runCode(debug) {
    openLog(true);
    clearLog();
    runLogs = [];
    if (runFrame) stopRun(true);
    appendLog('info', debug ? 'Debug execution started' : 'Execution started');
    logStatus.textContent = 'Running…';
    runStart = performance.now();
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.style.display = 'none';
    frame.srcdoc = buildSandbox();
    document.body.appendChild(frame);
    runFrame = frame;
    runTimeout = setTimeout(function () {
      appendLog('error', 'Execution timed out after 5 seconds');
      finishRun(false);
    }, 5000);
  }

  function stopRun(silent) {
    if (!runFrame) return;
    clearTimeout(runTimeout);
    runTimeout = null;
    if (!silent) {
      appendLog('warn', 'Execution stopped');
      logStatus.textContent = 'Stopped';
    }
    runFrame.remove();
    runFrame = null;
  }

  function finishRun(ok, result) {
    if (!runFrame) return;
    clearTimeout(runTimeout);
    runTimeout = null;
    const duration = (performance.now() - runStart) / 1000;
    if (result !== undefined && result !== '') appendLog('info', 'Returned: ' + result);
    appendLog(ok ? 'info' : 'error', ok ? 'Execution completed' : 'Execution failed');
    logStatus.textContent = (ok ? 'Completed' : 'Failed') + ' in ' + duration.toFixed(2) + 's';
    state.executions.unshift({
      id: uid(),
      at: Date.now(),
      duration: Number(duration.toFixed(2)),
      status: ok ? 'success' : 'error',
      logs: runLogs.slice()
    });
    state.executions = state.executions.slice(0, 40);
    state.lastRunAt = Date.now();
    saveNow();
    renderExecutions();
    const frame = runFrame;
    runFrame = null;
    frame.remove();
  }

  window.addEventListener('message', function (event) {
    if (!runFrame || event.source !== runFrame.contentWindow || !event.data || event.data.__as !== true) return;
    const data = event.data;
    if (data.type === 'ready') {
      runFrame.contentWindow.postMessage({ __asRun: true, code: currentScript() }, '*');
    } else if (data.type === 'log') {
      const message = (data.args || []).join(' ');
      appendLog(data.level || 'info', message);
      runLogs.push({ level: data.level || 'info', message: message });
    } else if (data.type === 'done') {
      finishRun(!!data.ok, data.result);
    }
  });

  // Deployments
  function deploymentMenu(anchor) {
    openMenu(anchor, [
      { label: 'New deployment', icon: 'deploy', action: newDeployment },
      { label: 'Manage deployments', icon: 'settings', action: manageDeployments },
      'separator',
      { label: 'Test deployments', disabled: true }
    ]);
  }

  function deploymentUrl() {
    const id = 'AKfycb' + Math.random().toString(36).slice(2, 18).toUpperCase();
    return 'https://script.google.com/macros/s/' + id + '/exec';
  }

  function newDeployment() {
    const body = document.createElement('div');
    body.innerHTML =
      '<div class="field"><label for="deployType">Select type</label>' +
      '<select class="select-input" id="deployType"><option>Web app</option><option>API executable</option><option>Add-on</option></select></div>' +
      '<div class="field"><label for="deployDescription">Description</label>' +
      '<input class="text-input" id="deployDescription" placeholder="Optional description" value="Web app"></div>' +
      '<div class="field"><label for="deployExecuteAs">Execute as</label>' +
      '<select class="select-input" id="deployExecuteAs"><option>Me</option><option>User accessing the web app</option></select></div>' +
      '<div class="field"><label for="deployAccess">Who has access</label>' +
      '<select class="select-input" id="deployAccess"><option>Only myself</option><option>Anyone with Google account</option><option selected>Anyone</option></select></div>' +
      '<p class="helper">The web app URL is simulated in this clone. Nothing is published to Google.</p>';

    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.gap = '8px';
    const cancel = document.createElement('button');
    cancel.className = 'text-btn';
    cancel.textContent = 'Cancel';
    const deploy = document.createElement('button');
    deploy.className = 'primary-btn';
    deploy.textContent = 'Deploy';
    footer.appendChild(cancel);
    footer.appendChild(deploy);

    const dialog = modal({ title: 'New deployment', body: body, footer: footer, width: 560 });
    cancel.addEventListener('click', dialog.close);
    deploy.addEventListener('click', function () {
      const type = body.querySelector('#deployType').value;
      const description = body.querySelector('#deployDescription').value.trim() || 'Web app';
      const executeAs = body.querySelector('#deployExecuteAs').value;
      const access = body.querySelector('#deployAccess').value;
      body.innerHTML = '<div class="deploy-loading"><span class="spinner lg"></span><div>Deploying your project…</div></div>';
      footer.style.display = 'none';
      setTimeout(function () {
        const deployment = {
          id: uid(),
          type: type,
          description: description,
          executeAs: executeAs,
          access: access,
          url: deploymentUrl(),
          createdAt: Date.now(),
          scopes: [
            'https://www.googleapis.com/auth/script.webapp.deploy',
            'https://www.googleapis.com/auth/userinfo.email'
          ]
        };
        state.deployments.unshift(deployment);
        pushHistory('Deployment created');
        saveNow();
        dialog.close();
        showDeploymentSuccess(deployment);
        renderOverview();
      }, 1300);
    });
  }

  function showDeploymentSuccess(deployment) {
    const body = document.createElement('div');
    body.innerHTML = '<div class="success-block">' + icon('check_circle') +
      '<h3>Deployment successfully created</h3>' +
      '<div class="helper">Your web app is ready at the URL below.</div>' +
      '<div class="url-box"><input readonly value="' + escapeHtml(deployment.url) + '"><button class="icon-btn tiny" id="copyDeployUrl" title="Copy URL">' + icon('content_copy', 'icon-sm') + '</button></div>' +
      '<div class="deploy-meta"><span class="pill">' + escapeHtml(deployment.type) + '</span><span class="pill">' + escapeHtml(deployment.access) + '</span><span class="pill">' + escapeHtml(deployment.executeAs) + '</span></div>' +
      '</div>';
    const footer = document.createElement('div');
    const open = document.createElement('button');
    open.className = 'outline-btn';
    open.textContent = 'Open web app';
    const done = document.createElement('button');
    done.className = 'primary-btn';
    done.textContent = 'Done';
    footer.appendChild(open);
    footer.appendChild(done);
    const dialog = modal({ title: 'Deployment', body: body, footer: footer, width: 560 });
    body.querySelector('#copyDeployUrl').addEventListener('click', function () {
      copyText(deployment.url);
      snackbar('Deployment URL copied');
    });
    open.addEventListener('click', function () {
      dialog.close();
      openVerification(deployment);
    });
    done.addEventListener('click', dialog.close);
  }

  function manageDeployments() {
    const body = document.createElement('div');
    const footer = document.createElement('div');
    const done = document.createElement('button');
    done.className = 'primary-btn';
    done.textContent = 'Done';
    footer.appendChild(done);
    const dialog = modal({ title: 'Manage deployments', body: body, footer: footer, width: 620 });

    function render() {
      body.innerHTML = '';
      if (!state.deployments.length) {
        body.innerHTML = '<div class="empty-state">' + icon('deploy') + 'No deployments yet. Use Deploy → New deployment.</div>';
        return;
      }
      state.deployments.forEach(function (deployment) {
        const row = document.createElement('div');
        row.className = 'list-row';
        row.innerHTML = '<div class="grow"><div style="font-size:13px">' + escapeHtml(deployment.description) + '</div>' +
          '<div class="muted">' + escapeHtml(deployment.url) + '</div></div>' +
          '<span class="pill">' + escapeHtml(deployment.type) + '</span>' +
          '<span class="pill">' + escapeHtml(deployment.access) + '</span>' +
          '<button class="icon-btn tiny" data-open title="Open web app">' + icon('open_in_new', 'icon-sm') + '</button>' +
          '<button class="icon-btn tiny" data-copy title="Copy URL">' + icon('content_copy', 'icon-sm') + '</button>' +
          '<button class="icon-btn tiny" data-delete title="Delete deployment">' + icon('delete', 'icon-sm') + '</button>';
        row.querySelector('[data-open]').addEventListener('click', function () {
          dialog.close();
          openVerification(deployment);
        });
        row.querySelector('[data-copy]').addEventListener('click', function () {
          copyText(deployment.url);
          snackbar('Deployment URL copied');
        });
        row.querySelector('[data-delete]').addEventListener('click', function () {
          confirmDialog('Delete deployment', 'Delete this deployment?', 'Delete', function () {
            state.deployments = state.deployments.filter(function (item) { return item.id !== deployment.id; });
            saveNow();
            render();
            renderOverview();
          });
        });
        body.appendChild(row);
      });
    }
    render();
    done.addEventListener('click', dialog.close);
  }

  // Unverified app consent simulation
  function warningTriangle() {
    return '<svg class="verify-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 210" aria-hidden="true">' +
      '<defs><clipPath id="triangle-clip"><polygon points="120,10 230,200 10,200"/></clipPath>' +
      '<mask id="shadow-union"><rect width="240" height="210" fill="black"/><polygon points="129,88 220,179 180,210 111,141" fill="white"/><polygon points="129,153 195,219 155,219 111,175" fill="white"/></mask>' +
      '<linearGradient id="smooth-shadow" gradientUnits="userSpaceOnUse" x1="115" y1="90" x2="185" y2="195"><stop offset="0%" stop-color="#000" stop-opacity=".26"/><stop offset="65%" stop-color="#000" stop-opacity=".08"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="120,10 230,200 10,200" fill="#DE3B2B"/>' +
      '<g clip-path="url(#triangle-clip)"><rect width="240" height="210" fill="url(#smooth-shadow)" mask="url(#shadow-union)"/></g>' +
      '<rect x="111" y="88" width="18" height="53" fill="#FFFFFF"/><rect x="111" y="153" width="18" height="22" fill="#FFFFFF"/></svg>';
  }

  function browserChrome(tabTitle, url) {
    return '<div class="browser-chrome">' +
      '<div class="browser-tabbar"><div class="browser-tab"><span class="favicon">G</span><span class="tab-title">' + escapeHtml(tabTitle) + '</span><span class="tab-close">×</span></div>' +
      '<div class="browser-window-controls"><span>–</span><span>□</span><span>×</span></div></div>' +
      '<div class="browser-addressbar"><span>←</span><span>→</span><span>⟳</span><div class="url-pill">' + icon('lock', 'icon-sm') + '<span class="url-text">' + escapeHtml(url) + '</span></div><span>☆</span></div>' +
      '</div>';
  }

  function openVerification(deployment) {
    const overlay = $('#verifyOverlay');
    let advanced = false;
    const consentUrl = 'https://accounts.google.com/signin/oauth/danger?authuser=0&part=...';

    function onKey(event) {
      if (event.key === 'Escape') close();
    }

    function close() {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      document.removeEventListener('keydown', onKey);
    }

    function renderWarning() {
      overlay.classList.remove('hidden');
      overlay.innerHTML = '<div class="verify-window" role="dialog" aria-modal="true" aria-label="Sign in - Google accounts">' +
        browserChrome('Sign in - Google accounts', consentUrl) +
        '<div class="verify-body">' + warningTriangle() +
          '<h1 class="verify-title">This app isn\'t verified</h1>' +
          '<p class="verify-copy">This app hasn\'t been verified by Google yet. Only proceed if you know and trust the developer.</p>' +
          '<div class="verify-actions"><button class="verify-advanced" id="verifyAdvanced">' + (advanced ? 'Hide Advanced' : 'Advanced') + '</button>' +
          '<button class="verify-safety" id="verifySafety">Back to safety</button></div>' +
          (advanced ? '<div class="verify-extra">Google hasn\'t reviewed this app yet and can\'t confirm it\'s authentic. Unverified apps may pose a threat to your personal data. <a href="#" id="verifyLearn">Learn more</a><br><a href="#" class="unsafe-link" id="verifyUnsafe">Go to script.google.com (unsafe)</a></div>' : '') +
        '</div></div>';
      $('#verifyAdvanced').addEventListener('click', function () { advanced = !advanced; renderWarning(); });
      $('#verifySafety').addEventListener('click', function () { close(); snackbar('Returned to safety'); });
      if (advanced) {
        $('#verifyLearn').addEventListener('click', function (event) {
          event.preventDefault();
          snackbar('This is a simulated Google verification warning');
        });
        $('#verifyUnsafe').addEventListener('click', function (event) {
          event.preventDefault();
          renderApp();
        });
      }
      $('#verifyAdvanced').focus();
    }

    function renderApp() {
      overlay.classList.remove('hidden');
      overlay.innerHTML = '<div class="verify-window" role="dialog" aria-modal="true" aria-label="Apps Script web app">' +
        browserChrome(deployment.description + ' - Apps Script', deployment.url) +
        '<div class="verify-body"><div class="verify-app"><div class="big-check">✓</div>' +
          '<h1>Hello from Apps Script</h1>' +
          '<p>Authorization granted. This is a simulated web app for <b>' + escapeHtml(deployment.description) + '</b>. Nothing was sent to Google.</p>' +
          '<button class="primary-btn" id="verifyAppClose" style="margin-top:14px">Close</button>' +
        '</div></div></div>';
      $('#verifyAppClose').addEventListener('click', close);
      $('#verifyAppClose').focus();
    }

    renderWarning();
    document.addEventListener('keydown', onKey);
  }

  // Share
  function shareDialog() {
    const body = document.createElement('div');
    body.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:12px">' +
      '<input class="text-input" id="shareEmail" placeholder="Add people and groups" style="flex:1">' +
      '<select class="select-input" id="shareRole" style="width:140px"><option>Editor</option><option>Viewer</option><option>Commenter</option></select>' +
      '</div><div id="sharePeople"></div>';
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
    const dialog = modal({ title: 'Share "' + state.projectName + '"', body: body, footer: footer });
    const people = body.querySelector('#sharePeople');
    function addPerson(name, role) {
      const row = document.createElement('div');
      row.className = 'share-person';
      row.innerHTML = '<span class="avatar" style="background:#188038">' + escapeHtml((name || 'C').charAt(0).toUpperCase()) + '</span>' +
        '<div class="grow"><div style="font-size:13px">' + escapeHtml(name) + '</div><div class="helper">' + escapeHtml(role) + '</div></div>';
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
      snackbar('Project link copied');
    });
    done.addEventListener('click', dialog.close);
  }

  // History
  function pushHistory(label) {
    state.history.unshift({
      id: uid(),
      at: Date.now(),
      label: label,
      projectName: state.projectName,
      files: JSON.parse(JSON.stringify(state.files))
    });
    state.history = state.history.slice(0, 30);
  }

  function manualSave() {
    pushHistory('Manual save');
    saveNow();
    renderHistory();
    snackbar('Project saved');
  }

  function restoreHistory(entry) {
    confirmDialog('Restore version', 'Replace the current files with this version from ' + new Date(entry.at).toLocaleString() + '?', 'Restore', function () {
      state.files = JSON.parse(JSON.stringify(entry.files));
      state.projectName = entry.projectName;
      state.activeFileId = state.files[0].id;
      pushHistory('Restored version');
      saveNow();
      renderHeader();
      renderFiles();
      loadEditor();
      renderHistory();
      snackbar('Version restored');
    });
  }

  // Views
  function formatTimestamp(ts) {
    if (!ts) return '-';
    const date = new Date(ts);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function detailRow(label, value) {
    return '<div class="detail-row"><span class="detail-label">' + escapeHtml(label) + '</span><span class="detail-value">' + escapeHtml(value) + '</span></div>';
  }

  function overviewDeployments() {
    if (overviewTab === 'head') return state.deployments.slice(0, 1);
    if (overviewTab === '7day') return state.deployments.filter(function (d) { return d.createdAt >= Date.now() - 7 * 86400000; });
    return state.deployments;
  }

  function overviewExecutions() {
    if (overviewTab === 'head') return state.executions.slice(0, 10);
    if (overviewTab === '7day') return state.executions.filter(function (e) { return e.at >= Date.now() - 7 * 86400000; });
    return state.executions;
  }

  function makeProjectCopy() {
    const copy = JSON.parse(JSON.stringify(state));
    copy.projectName = state.projectName + ' copy';
    copy.scriptId = '1kzEnh_' + Math.random().toString(36).slice(2, 14);
    copy.createdAt = Date.now();
    copy.lastModifiedAt = Date.now();
    copy.starred = false;
    copy.deployments = [];
    copy.executions = [];
    copy.triggers = [];
    copy.history = [];
    copy.files = copy.files.map(function (file) { file.id = uid(); return file; });
    copy.activeFileId = copy.files[0].id;
    state = copy;
    saveNow();
    renderAll();
    switchView('overview');
    snackbar('Project copied');
  }

  function deleteProject() {
    confirmDialog('Delete project', 'Delete "' + state.projectName + '" forever? This cannot be undone.', 'Delete', function () {
      state = defaultState();
      saveNow();
      renderAll();
      switchView('overview');
      snackbar('Project deleted');
    });
  }

  function toggleStar() {
    state.starred = !state.starred;
    saveNow();
    renderOverview();
  }

  function renderOverview() {
    const target = $('#overviewContent');
    if (!target) return;
    const deployments = overviewDeployments();
    const executions = overviewExecutions();
    const errors = executions.filter(function (e) { return e.status !== 'success'; }).length;
    const errorRate = executions.length ? Math.round(errors / executions.length * 100) + '%' : '-';
    const users = executions.length ? 1 : '-';
    let scopesHtml = '';
    if (overviewTab === 'all') {
      scopesHtml = '<p>Please select one of the deployment tabs other than "All" to view OAuth scopes.</p>';
    } else if (!deployments.length) {
      scopesHtml = '<p>No scopes are requested for this deployment.</p>';
    } else {
      const scopes = [];
      deployments.forEach(function (d) { (d.scopes || []).forEach(function (s) { if (scopes.indexOf(s) < 0) scopes.push(s); }); });
      scopesHtml = scopes.length
        ? '<div style="display:flex;flex-direction:column;gap:6px">' + scopes.map(function (s) { return '<code style="font:12px var(--mono);color:var(--text-2)">' + escapeHtml(s) + '</code>'; }).join('') + '</div>'
        : '<p>No scopes are requested for this deployment.</p>';
    }
    const deploymentRows = deployments.length ? deployments.map(function (d) {
      return '<div class="deployment-row"><div class="grow"><div>' + escapeHtml(d.description) + '</div><div class="url">' + escapeHtml(d.url) + '</div></div>' +
        '<span class="pill">' + escapeHtml(d.type) + '</span>' +
        '<button class="icon-btn tiny" data-copy="' + d.id + '" title="Copy URL">' + icon('content_copy', 'icon-sm') + '</button>' +
        '<button class="icon-btn tiny" data-open="' + d.id + '" title="Open web app">' + icon('open_in_new', 'icon-sm') + '</button></div>';
    }).join('') : '<p>No deployments in this view.</p>';

    target.innerHTML =
      '<div class="overview-head"><h1 class="view-title">Overview</h1><div class="overview-actions">' +
        '<button class="text-btn" id="makeCopyBtn">' + icon('content_copy', 'icon-sm') + ' Make a copy</button>' +
        '<button class="icon-btn ' + (state.starred ? 'star-on' : '') + '" id="starProjectBtn" title="' + (state.starred ? 'Remove from Starred' : 'Add to Starred') + '">' + icon('star') + '</button>' +
        '<button class="icon-btn" id="deleteProjectBtn" title="Delete project forever">' + icon('delete') + '</button>' +
      '</div></div>' +
      '<div class="details-panel">' +
        detailRow('Apps Script', 'Container') +
        detailRow('Container', state.containerName || 'Untitled spreadsheet') +
        detailRow('Owner', 'Me') +
        detailRow('Your role', 'Owner') +
        detailRow('Created', formatTimestamp(state.createdAt)) +
        detailRow('Status', '-') +
        detailRow('Last modified', formatTimestamp(state.lastModifiedAt) + ' by me') +
        detailRow('Last ran', state.lastRunAt ? formatTimestamp(state.lastRunAt) : '-') +
      '</div>' +
      '<div class="deployment-tabs">' +
        ['all', 'head', '7day'].map(function (tab) {
          const labels = { all: 'All', head: 'Head', '7day': '7 Day' };
          return '<button class="deployment-tab ' + (overviewTab === tab ? 'active' : '') + '" data-tab="' + tab + '">' + labels[tab] + '</button>';
        }).join('') +
      '</div>' +
      '<div class="summary-grid">' +
        '<div class="summary-card"><h3>Error rate</h3><div class="summary-value">' + errorRate + '</div><div class="summary-note">% of executions w/ errors</div></div>' +
        '<div class="summary-card"><h3>Executions</h3><div class="summary-value">' + (executions.length || '-') + '</div><div class="summary-note"># of times your scripts ran</div></div>' +
        '<div class="summary-card"><h3>Users</h3><div class="summary-value">' + users + '</div><div class="summary-note"># of users for your script</div></div>' +
      '</div>' +
      '<div class="panel-box"><h2>Health</h2><p>Graph unavailable.</p></div>' +
      '<div class="panel-box"><h2>Project OAuth Scopes</h2>' + scopesHtml + '</div>' +
      '<div class="panel-box"><h2>Deployments</h2><div class="deployment-list">' + deploymentRows + '</div></div>';

    $('#makeCopyBtn', target).addEventListener('click', makeProjectCopy);
    $('#starProjectBtn', target).addEventListener('click', toggleStar);
    $('#deleteProjectBtn', target).addEventListener('click', deleteProject);
    $$('[data-tab]', target).forEach(function (btn) {
      btn.addEventListener('click', function () { overviewTab = btn.dataset.tab; renderOverview(); });
    });
    $$('[data-copy]', target).forEach(function (btn) {
      btn.addEventListener('click', function () {
        const dep = state.deployments.find(function (d) { return d.id === btn.dataset.copy; });
        if (dep) { copyText(dep.url); snackbar('Deployment URL copied'); }
      });
    });
    $$('[data-open]', target).forEach(function (btn) {
      btn.addEventListener('click', function () {
        const dep = state.deployments.find(function (d) { return d.id === btn.dataset.open; });
        if (dep) openVerification(dep);
      });
    });
  }

  function renderHistory() {
    const target = $('#historyContent');
    if (!target) return;
    if (!state.history.length) {
      target.innerHTML = '<div class="empty-state">' + icon('history') + 'No saved versions yet. Use the Save button or deploy to create one.</div>';
      return;
    }
    target.innerHTML = '';
    state.history.forEach(function (entry) {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = '<div class="grow"><div>' + escapeHtml(entry.label) + '</div><div class="muted">' + escapeHtml(new Date(entry.at).toLocaleString()) + ' · ' + entry.files.length + ' files</div></div>' +
        '<button class="outline-btn" style="height:30px">Restore</button>';
      row.querySelector('button').addEventListener('click', function () { restoreHistory(entry); });
      target.appendChild(row);
    });
  }

  function chipHtml(scope, key, label, value) {
    return '<button class="filter-chip ' + (value !== 'All' ? 'active' : '') + '" data-scope="' + scope + '" data-filter="' + key + '">' +
      escapeHtml(label + (value !== 'All' ? ': ' + value : '')) + icon('arrow_drop_down', 'icon-sm') + '</button>';
  }

  function bindFilterChips(target, scope, filters, optionsMap, onChange) {
    $$('[data-filter][data-scope="' + scope + '"]', target).forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.dataset.filter;
        openMenu(btn, (optionsMap[key] || ['All']).map(function (option) {
          return {
            label: option,
            checked: filters[key] === option,
            action: function () { filters[key] = option; onChange(); }
          };
        }));
      });
    });
  }

  function filteredTriggers() {
    return state.triggers.filter(function (trigger) {
      if (triggerFilters.ownedBy !== 'All' && triggerFilters.ownedBy !== 'Me') return false;
      if (triggerFilters.lastRun !== 'All') {
        if (triggerFilters.lastRun === 'Never' && trigger.lastRun) return false;
        if (triggerFilters.lastRun === 'Last 7 days' && (!trigger.lastRun || Date.now() - trigger.lastRun > 7 * 86400000)) return false;
      }
      if (triggerFilters.deployment !== 'All') return false;
      if (triggerFilters.event !== 'All' && trigger.event !== triggerFilters.event) return false;
      if (triggerFilters.fn !== 'All' && trigger.fn !== triggerFilters.fn) return false;
      if (triggerFilters.errorRate !== 'All') return false;
      return true;
    });
  }

  function renderTriggers() {
    const target = $('#triggersContent');
    if (!target) return;
    const rows = filteredTriggers();
    const fns = ['All'].concat(Array.from(new Set(state.triggers.map(function (t) { return t.fn; }))));
    const options = {
      ownedBy: ['All', 'Me'],
      lastRun: ['All', 'Never', 'Last 7 days'],
      deployment: ['All'].concat(state.deployments.map(function (d) { return d.description; })),
      event: ['All', 'Time-driven', 'From spreadsheet', 'From form'],
      fn: fns,
      errorRate: ['All', '0%']
    };
    const chips = [
      chipHtml('trigger', 'ownedBy', 'Owned by', triggerFilters.ownedBy),
      chipHtml('trigger', 'lastRun', 'Last run', triggerFilters.lastRun),
      chipHtml('trigger', 'deployment', 'Deployment', triggerFilters.deployment),
      chipHtml('trigger', 'event', 'Event', triggerFilters.event),
      chipHtml('trigger', 'fn', 'Function', triggerFilters.fn),
      chipHtml('trigger', 'errorRate', 'Error rate', triggerFilters.errorRate)
    ].join('');
    const body = rows.length ? rows.map(function (trigger) {
      return '<tr data-trigger="' + trigger.id + '"><td>Me</td><td>-</td><td>-</td><td>' + escapeHtml(trigger.event) + '</td><td>' + escapeHtml(trigger.fn) + '</td><td>-</td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty-results"><b>No results</b>Try adjusting your filter criteria or create a new trigger.</div></td></tr>';

    target.innerHTML =
      '<div class="filter-toolbar"><span>Showing ' + state.triggers.length + ' triggers</span><span class="grow"></span></div>' +
      '<div class="table-filterbar">' + chips + '</div>' +
      '<table class="data-table"><thead><tr><th style="width:16%">Owned by</th><th style="width:14%">Last run</th><th style="width:16%">Deployment</th><th style="width:18%">Event</th><th style="width:18%">Function</th><th style="width:18%">Error rate</th></tr></thead><tbody>' + body + '</tbody></table>';

    bindFilterChips(target, 'trigger', triggerFilters, options, renderTriggers);
    $$('[data-trigger]', target).forEach(function (row) {
      row.addEventListener('click', function () {
        const trigger = state.triggers.find(function (t) { return t.id === row.dataset.trigger; });
        if (!trigger) return;
        const bodyEl = document.createElement('div');
        bodyEl.innerHTML = '<div class="details-panel" style="margin:0"><div class="detail-row"><span class="detail-label">Function</span><span class="detail-value">' + escapeHtml(trigger.fn) + '</span></div>' +
          '<div class="detail-row"><span class="detail-label">Event source</span><span class="detail-value">' + escapeHtml(trigger.event) + '</span></div>' +
          '<div class="detail-row"><span class="detail-label">Event type</span><span class="detail-value">' + escapeHtml(trigger.type) + '</span></div>' +
          '<div class="detail-row"><span class="detail-label">Owned by</span><span class="detail-value">Me</span></div></div>';
        const footer = document.createElement('div');
        footer.style.display = 'flex';
        footer.style.gap = '8px';
        const close = document.createElement('button');
        close.className = 'text-btn';
        close.textContent = 'Close';
        const del = document.createElement('button');
        del.className = 'primary-btn';
        del.style.background = 'var(--red)';
        del.textContent = 'Delete trigger';
        footer.appendChild(close);
        footer.appendChild(del);
        const dialog = modal({ title: 'Trigger details', body: bodyEl, footer: footer, width: 480 });
        close.addEventListener('click', dialog.close);
        del.addEventListener('click', function () {
          state.triggers = state.triggers.filter(function (item) { return item.id !== trigger.id; });
          saveNow();
          renderTriggers();
          dialog.close();
        });
      });
    });
  }

  function addTrigger() {
    const body = document.createElement('div');
    body.innerHTML =
      '<div class="field"><label for="triggerFn">Function to run</label><input class="text-input" id="triggerFn" value="myFunction"></div>' +
      '<div class="field"><label for="triggerEvent">Event source</label><select class="select-input" id="triggerEvent"><option>Time-driven</option><option>From spreadsheet</option><option>From form</option></select></div>' +
      '<div class="field"><label for="triggerType">Event type</label><select class="select-input" id="triggerType"><option>Hour timer</option><option>Day timer</option><option>On open</option><option>On edit</option><option>On form submit</option></select></div>';
    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.gap = '8px';
    const cancel = document.createElement('button');
    cancel.className = 'text-btn';
    cancel.textContent = 'Cancel';
    const save = document.createElement('button');
    save.className = 'primary-btn';
    save.textContent = 'Save';
    footer.appendChild(cancel);
    footer.appendChild(save);
    const dialog = modal({ title: 'Add trigger', body: body, footer: footer, width: 480 });
    cancel.addEventListener('click', dialog.close);
    save.addEventListener('click', function () {
      state.triggers.push({
        id: uid(),
        fn: body.querySelector('#triggerFn').value.trim() || 'myFunction',
        event: body.querySelector('#triggerEvent').value,
        type: body.querySelector('#triggerType').value,
        createdAt: Date.now(),
        lastRun: null
      });
      saveNow();
      renderTriggers();
      dialog.close();
    });
  }

  function filteredExecutions() {
    return state.executions.filter(function (execution) {
      if (executionFilters.fn !== 'All' && executionFilters.fn !== 'myFunction') return false;
      if (executionFilters.type !== 'All' && executionFilters.type !== 'Editor') return false;
      if (executionFilters.status !== 'All') {
        const ok = execution.status === 'success';
        if (executionFilters.status === 'Completed' && !ok) return false;
        if (executionFilters.status === 'Failed' && ok) return false;
      }
      if (executionFilters.duration !== 'All') {
        if (executionFilters.duration === 'Under 1s' && execution.duration >= 1) return false;
        if (executionFilters.duration === '1s or more' && execution.duration < 1) return false;
      }
      if (executionFilters.start !== 'All') {
        const limit = executionFilters.start === 'Last hour' ? 3600000 : executionFilters.start === 'Last 24 hours' ? 86400000 : 7 * 86400000;
        if (Date.now() - execution.at > limit) return false;
      }
      if (executionFilters.deployment !== 'All') return false;
      return true;
    });
  }

  function renderExecutions() {
    const target = $('#executionsContent');
    if (!target) return;
    const rows = filteredExecutions();
    const options = {
      deployment: ['All'].concat(state.deployments.map(function (d) { return d.description; })),
      fn: ['All', 'myFunction'],
      type: ['All', 'Editor', 'Web app'],
      start: ['All', 'Last hour', 'Last 24 hours', 'Last 7 days'],
      duration: ['All', 'Under 1s', '1s or more'],
      status: ['All', 'Completed', 'Failed']
    };
    const chips = [
      chipHtml('exec', 'deployment', 'Deployment', executionFilters.deployment),
      chipHtml('exec', 'fn', 'Function', executionFilters.fn),
      chipHtml('exec', 'type', 'Type', executionFilters.type),
      chipHtml('exec', 'start', 'Start Time', executionFilters.start),
      chipHtml('exec', 'duration', 'Duration', executionFilters.duration),
      chipHtml('exec', 'status', 'Status', executionFilters.status)
    ].join('');
    const body = rows.length ? rows.map(function (execution) {
      return '<tr data-exec="' + execution.id + '"><td>-</td><td>myFunction</td><td>Editor</td><td>' + escapeHtml(new Date(execution.at).toLocaleString()) + '</td><td>' + execution.duration.toFixed(2) + 's</td><td><span class="pill ' + (execution.status === 'success' ? 'ok' : 'fail') + '">' + (execution.status === 'success' ? 'Completed' : 'Failed') + '</span></td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty-results"><b>No results</b>Try adjusting your filter criteria.</div></td></tr>';

    target.innerHTML =
      '<div class="view-head"><h1 class="view-title">Executions</h1><button class="icon-btn" id="clearExecIcon" title="Clear executions">' + icon('delete') + '</button></div>' +
      '<div class="filter-toolbar"><span>Showing ' + state.executions.length + ' executions over last 7 days</span><span class="grow"></span>' +
        '<label class="realtime-label">Show in real time: <input type="checkbox" id="execRealtime" ' + (state.realtimeExecutions ? 'checked' : '') + '></label></div>' +
      '<div class="table-filterbar">' + chips + '</div>' +
      '<table class="data-table"><thead><tr><th style="width:16%">Deployment</th><th style="width:15%">Function</th><th style="width:12%">Type</th><th style="width:20%">Start Time</th><th style="width:12%">Duration</th><th style="width:14%">Status</th></tr></thead><tbody>' + body + '</tbody></table>';

    bindFilterChips(target, 'exec', executionFilters, options, renderExecutions);
    $('#execRealtime', target).addEventListener('change', function (event) {
      state.realtimeExecutions = event.target.checked;
      saveNow();
    });
    $('#clearExecIcon', target).addEventListener('click', function () {
      confirmDialog('Clear executions', 'Delete all execution history?', 'Clear', function () {
        state.executions = [];
        state.lastRunAt = null;
        saveNow();
        renderExecutions();
        renderOverview();
      });
    });
    $$('[data-exec]', target).forEach(function (row) {
      row.addEventListener('click', function () {
        const execution = state.executions.find(function (e) { return e.id === row.dataset.exec; });
        if (!execution) return;
        const bodyHtml = '<pre style="font:12px/1.6 var(--mono);white-space:pre-wrap;max-height:360px;overflow:auto">' +
          escapeHtml(execution.logs.map(function (log) { return '[' + log.level + '] ' + log.message; }).join('\n') || 'No logs captured.') + '</pre>';
        modal({ title: 'Execution details', body: bodyHtml, width: 640 });
      });
    });
  }

  function renderSettings() {
    const target = $('#settingsContent');
    if (!target) return;
    const timezoneOptions = TIMEZONES.map(function (tz) {
      return '<option value="' + escapeHtml(tz) + '" ' + (state.timezone === tz ? 'selected' : '') + '>' + escapeHtml(tz) + '</option>';
    }).join('');
    const properties = (state.scriptProperties || []).length
      ? state.scriptProperties.map(function (property) {
        return '<div class="prop-row"><span class="key">' + escapeHtml(property.key) + '</span><span class="val">' + escapeHtml(property.value) + '</span>' +
          '<button class="icon-btn tiny" data-del-prop="' + property.id + '" title="Delete property">' + icon('delete', 'icon-sm') + '</button></div>';
      }).join('')
      : '<p class="helper" style="padding:8px 0">No script properties.</p>';

    target.innerHTML =
      '<div class="view-head"><h1 class="view-title">Project Settings</h1></div>' +
      '<div class="settings-section">' +
        '<h2>General settings</h2>' +
        '<p>Settings that pertain to the entire Apps Script project. Changes to these settings will not impact your existing deployment.</p>' +
        '<div class="field"><label for="settingsTimezone">Time zone</label><select class="select-input" id="settingsTimezone">' + timezoneOptions + '</select></div>' +
        '<label class="check-row"><input type="checkbox" id="settingLogExceptions" ' + (state.logExceptions ? 'checked' : '') + '> Log uncaught exceptions to Cloud logs</label>' +
        '<label class="check-row"><input type="checkbox" id="settingV8" ' + (state.v8Runtime ? 'checked' : '') + '> Enable Chrome V8 runtime</label>' +
        '<label class="check-row"><input type="checkbox" id="settingShowManifest" ' + (state.showManifest ? 'checked' : '') + '> Show "appsscript.json" manifest file in editor</label>' +
      '</div>' +
      '<div class="settings-section">' +
        '<h2>IDs</h2><p>IDs are the unique identifiers of your Apps Script project.</p>' +
        '<div class="id-row"><span class="id-label">Script ID</span><code>' + escapeHtml(state.scriptId) + '</code><button class="text-btn" id="copyScriptId">' + icon('content_copy', 'icon-sm') + ' Copy</button></div>' +
      '</div>' +
      '<div class="settings-section">' +
        '<h2>Google Cloud Platform (GCP) Project</h2>' +
        '<p>Apps Script projects use Google Cloud Platform to manage authorizations, advanced services, and other details. To learn more, visit <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">Google Cloud Platform</a>.</p>' +
        '<div class="id-row"><span class="id-label">GCP Project Number</span><code>' + escapeHtml(state.gcpProjectNumber) + '</code><button class="outline-btn" id="changeGcpBtn">Change project</button></div>' +
      '</div>' +
      '<div class="settings-section">' +
        '<h2>Script Properties</h2>' +
        '<p>Script properties provide a simple and powerful way of defining and exposing custom properties for a specific object instance. <a href="https://developers.google.com/apps-script/guides/properties" target="_blank" rel="noopener">Learn more</a> in script properties documentation.</p>' +
        '<div style="border:1px solid var(--line);border-radius:4px;overflow:hidden;margin-bottom:12px">' + properties + '</div>' +
        '<button class="outline-btn" id="addPropBtn">Add script property</button>' +
      '</div>';

    $('#settingsTimezone', target).addEventListener('change', function (event) {
      state.timezone = event.target.value;
      saveNow();
    });
    $('#settingLogExceptions', target).addEventListener('change', function (event) {
      state.logExceptions = event.target.checked;
      saveNow();
    });
    $('#settingV8', target).addEventListener('change', function (event) {
      state.v8Runtime = event.target.checked;
      saveNow();
    });
    $('#settingShowManifest', target).addEventListener('change', function (event) {
      state.showManifest = event.target.checked;
      saveNow();
    });
    $('#copyScriptId', target).addEventListener('click', function () {
      copyText(state.scriptId);
      snackbar('Script ID copied');
    });
    $('#changeGcpBtn', target).addEventListener('click', function () {
      const body = document.createElement('div');
      body.innerHTML = '<div class="field"><label for="gcpInput">GCP project number</label><input class="text-input" id="gcpInput" value="' + escapeHtml(state.gcpProjectNumber) + '"></div>';
      const footer = document.createElement('div');
      footer.style.display = 'flex';
      footer.style.gap = '8px';
      const cancel = document.createElement('button');
      cancel.className = 'text-btn';
      cancel.textContent = 'Cancel';
      const save = document.createElement('button');
      save.className = 'primary-btn';
      save.textContent = 'Save';
      footer.appendChild(cancel);
      footer.appendChild(save);
      const dialog = modal({ title: 'Change GCP project', body: body, footer: footer, width: 440 });
      cancel.addEventListener('click', dialog.close);
      save.addEventListener('click', function () {
        const value = body.querySelector('#gcpInput').value.trim();
        if (value) {
          state.gcpProjectNumber = value;
          saveNow();
          renderSettings();
        }
        dialog.close();
      });
    });
    $$('[data-del-prop]', target).forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.scriptProperties = state.scriptProperties.filter(function (p) { return p.id !== btn.dataset.delProp; });
        saveNow();
        renderSettings();
      });
    });
    $('#addPropBtn', target).addEventListener('click', function () {
      const body = document.createElement('div');
      body.innerHTML = '<div class="field"><label for="propKey">Key</label><input class="text-input" id="propKey"></div>' +
        '<div class="field"><label for="propValue">Value</label><input class="text-input" id="propValue"></div>';
      const footer = document.createElement('div');
      footer.style.display = 'flex';
      footer.style.gap = '8px';
      const cancel = document.createElement('button');
      cancel.className = 'text-btn';
      cancel.textContent = 'Cancel';
      const save = document.createElement('button');
      save.className = 'primary-btn';
      save.textContent = 'Add';
      footer.appendChild(cancel);
      footer.appendChild(save);
      const dialog = modal({ title: 'Add script property', body: body, footer: footer, width: 440 });
      cancel.addEventListener('click', dialog.close);
      save.addEventListener('click', function () {
        const key = body.querySelector('#propKey').value.trim();
        const value = body.querySelector('#propValue').value;
        if (!key) return;
        state.scriptProperties.push({ id: uid(), key: key, value: value });
        saveNow();
        renderSettings();
        dialog.close();
      });
    });
  }

  function switchView(view) {
    currentView = view;
    $$('.rail-item').forEach(function (item) { item.classList.toggle('active', item.dataset.view === view); });
    $$('[data-view-panel]').forEach(function (panel) { panel.classList.toggle('hidden', panel.dataset.viewPanel !== view); });
    if (view === 'overview') renderOverview();
    if (view === 'history') renderHistory();
    if (view === 'triggers') renderTriggers();
    if (view === 'executions') renderExecutions();
    if (view === 'settings') renderSettings();
    if (view === 'editor') setTimeout(function () { codeInput.focus(); }, 0);
  }

  function renameProject() {
    const body = document.createElement('div');
    body.innerHTML = '<div class="field"><label for="projectRenameInput">Project name</label><input class="text-input" id="projectRenameInput" value="' + escapeHtml(state.projectName) + '"></div>';
    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.gap = '8px';
    const cancel = document.createElement('button');
    cancel.className = 'text-btn';
    cancel.textContent = 'Cancel';
    const save = document.createElement('button');
    save.className = 'primary-btn';
    save.textContent = 'Save';
    footer.appendChild(cancel);
    footer.appendChild(save);
    const dialog = modal({ title: 'Rename project', body: body, footer: footer, width: 440 });
    const input = body.querySelector('#projectRenameInput');
    input.focus();
    input.select();
    cancel.addEventListener('click', dialog.close);
    save.addEventListener('click', function () {
      const value = input.value.trim();
      if (value) {
        state.projectName = value;
        saveNow();
        renderHeader();
        renderSettings();
      }
      dialog.close();
    });
  }

  function showWelcome(force) {
    if (!force && state.dismissedGettingStarted) return;
    $('#gettingStarted').classList.remove('hidden');
  }

  function hideWelcome() {
    const dontShow = $('#welcomeDontShow').checked;
    if (dontShow) {
      state.dismissedGettingStarted = true;
      saveNow();
    }
    $('#gettingStarted').classList.add('hidden');
  }

  function supportDialog() {
    modal({
      title: 'Support',
      body: '<p class="helper" style="font-size:14px;color:#202124;line-height:1.6">This is a local clone of the Apps Script editor. Nothing is sent to Google. For the real product, visit <a href="https://developers.google.com/apps-script" target="_blank" rel="noopener">developers.google.com/apps-script</a>.</p>',
      width: 480
    });
  }

  function infoDialog() {
    modal({
      title: 'Report a problem',
      body: '<p class="helper" style="font-size:14px;color:#202124;line-height:1.6">This clone stores your project in this browser only. If something looks broken, try reloading, or clear the saved project from Project Settings.</p>',
      width: 480
    });
  }

  // Wiring
  function initIcons() {
    $('#renameProjectBtn').innerHTML = icon('edit', 'icon-sm');
    $('#saveStatus .save-icon').innerHTML = icon('cloud_done', 'icon-sm');
    $('#shareBtn .share-icon').innerHTML = icon('person_add', 'icon-sm');
    $('#helpBtn').innerHTML = icon('help');
    $('#supportBtn').innerHTML = icon('info');
    $('#infoBtn').innerHTML = icon('warning');
    $('#sortFilesBtn').innerHTML = icon('sort', 'icon-sm');
    $('#addFileBtn').innerHTML = icon('add');
    $('#addLibraryBtn').innerHTML = icon('add');
    $('#addServiceBtn').innerHTML = icon('add');
    $('#runBtn .run-icon').innerHTML = icon('play', 'icon-sm');
    $('#debugBtn .debug-icon').innerHTML = icon('bug', 'icon-sm');
    $('#saveBtn').innerHTML = icon('save');
    $('#toggleLogBtn').innerHTML = icon('menu');
    $('#closeLogBtn').innerHTML = icon('close', 'icon-sm');
    $('#welcomeClose').innerHTML = icon('close', 'icon-sm');
    const rail = [
      ['overview', 'Overview', 'grid'],
      ['editor', 'Editor', 'code'],
      ['history', 'Project History', 'history'],
      ['triggers', 'Triggers', 'schedule'],
      ['executions', 'Executions', 'play'],
      ['settings', 'Project Settings', 'settings']
    ];
    $$('.rail-item').forEach(function (item, index) {
      const entry = rail[index];
      item.dataset.view = entry[0];
      item.title = entry[1];
      item.setAttribute('aria-label', entry[1]);
      item.innerHTML = icon(entry[2]) + '<span>' + entry[1] + '</span>';
      item.addEventListener('click', function () { switchView(entry[0]); });
    });
  }

  function renderAll() {
    renderHeader();
    renderFiles();
    loadEditor();
    renderOverview();
    renderHistory();
    renderTriggers();
    renderExecutions();
    renderSettings();
  }

  $('#projectNameBtn').addEventListener('click', renameProject);
  $('#renameProjectBtn').addEventListener('click', renameProject);
  $('#deployBtn').addEventListener('click', function () { deploymentMenu(this); });
  $('#shareBtn').addEventListener('click', shareDialog);
  $('#helpBtn').addEventListener('click', function () { showWelcome(true); });
  $('#supportBtn').addEventListener('click', supportDialog);
  $('#infoBtn').addEventListener('click', infoDialog);
  $('#addFileBtn').addEventListener('click', function () {
    openMenu(this, [
      { label: 'Script', icon: 'code', action: function () { createFile('gs'); } },
      { label: 'HTML', icon: 'html', action: function () { createFile('html'); } },
      { label: 'JSON', icon: 'json', action: function () { createFile('json'); } }
    ]);
  });
  $('#sortFilesBtn').addEventListener('click', sortFiles);
  $('#addLibraryBtn').addEventListener('click', function () { snackbar('Libraries are not available in this clone'); });
  $('#addServiceBtn').addEventListener('click', function () { snackbar('Services are not available in this clone'); });
  $('#runBtn').addEventListener('click', function () { runCode(false); });
  $('#debugBtn').addEventListener('click', function () { runCode(true); });
  $('#saveBtn').addEventListener('click', manualSave);
  $('#toggleLogBtn').addEventListener('click', function () { openLog(executionLog.classList.contains('hidden')); });
  $('#closeLogBtn').addEventListener('click', function () { openLog(false); });
  $('#clearLogBtn').addEventListener('click', clearLog);
  $('#welcomeClose').addEventListener('click', hideWelcome);
  $('#welcomeStart').addEventListener('click', hideWelcome);
  $('#clearHistoryBtn').addEventListener('click', function () {
    confirmDialog('Clear history', 'Delete all saved versions?', 'Clear', function () {
      state.history = [];
      saveNow();
      renderHistory();
    });
  });
  $('#addTriggerBtn').addEventListener('click', addTrigger);

  window.addEventListener('beforeunload', function () { store.set(STORAGE_KEY, state); });

  initIcons();
  renderAll();
  switchView('editor');
  clearLog();
  setTimeout(function () { showWelcome(false); }, 250);
})();
