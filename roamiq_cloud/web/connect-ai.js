


(function () {
  'use strict';


  const ROUTES = {
    state: 'api/connect-ai/state',
    enable: 'api/connect-ai/enable',
    disable: 'api/connect-ai/disable',
    kill: 'api/connect-ai/kill',
    keys: 'api/connect-ai/keys',
    keyDelete: (id) => 'api/connect-ai/keys/' + encodeURIComponent(id),
    chatApprovals: (id) => 'api/connect-ai/keys/' + encodeURIComponent(id) + '/in-chat',
    approvals: 'api/connect-ai/approvals',
    decide: (id) => 'api/connect-ai/approvals/' + encodeURIComponent(id),
    settings: 'api/connect-ai/settings',
  };
  const AGENT_HEADER = { 'X-RoamIQ-Agent': '1' };
  const DEFAULT_PORT = 8129;
  const MCP_REMOTE_VERSION = '0.18.3';
  const KEY_PLACEHOLDER = 'rqmcp_...';
  const POLL_STATE_MS = 3000;
  const POLL_APPROVALS_MS = 10000;
  const RESTART_GIVE_UP_MS = 180000;


  function mcpUrl(address, port) {
    const a = String(address || '').trim() || 'your-hub-address';
    const host = a.indexOf(':') >= 0 && a.charAt(0) !== '[' ? '[' + a + ']' : a;
    return 'http://' + host + ':' + (port || DEFAULT_PORT) + '/mcp';
  }


  const ENV_VAR = 'ROAMIQ_MCP_BEARER';
  const HEADER_FILE_EXAMPLE = 'C:\\Users\\you\\.roamiq-mcp-headers.txt';

  function exportLine(key) { return 'export ' + ENV_VAR + '=' + (key || KEY_PLACEHOLDER); }


  function claudeCodeMcpJson(url) {
    return JSON.stringify({ mcpServers: { roamiq: { type: 'http', url: url,
      headers: { Authorization: 'Bearer ${' + ENV_VAR + '}' } } } }, null, 2);
  }

  function claudeCodeCommand(url) {
    return 'claude mcp add --transport http --scope user roamiq ' + url + ' --header "Authorization: Bearer $' + ENV_VAR + '"';
  }


  function claudeDesktopJson(url) {
    return JSON.stringify({ mcpServers: { roamiq: { command: 'npx', args: ['-y', 'mcp-remote@' + MCP_REMOTE_VERSION, url,
      '--allow-http', '--transport', 'http-only', '--header-file', HEADER_FILE_EXAMPLE] } } }, null, 2);
  }
  function headerFileLine(key) { return 'Authorization: Bearer ' + (key || KEY_PLACEHOLDER); }

  function claudeDesktopInlineJson(url, key) {
    return JSON.stringify({ mcpServers: { roamiq: { command: 'npx', args: ['-y', 'mcp-remote@' + MCP_REMOTE_VERSION, url,
      '--allow-http', '--transport', 'http-only', '--header', 'Authorization:${ROAMIQ_AUTH}'],
      env: { ROAMIQ_AUTH: 'Bearer ' + (key || KEY_PLACEHOLDER) } } } }, null, 2);
  }

  function cursorJson(url) {
    return JSON.stringify({ mcpServers: { roamiq: { url: url,
      headers: { Authorization: 'Bearer ${env:' + ENV_VAR + '}' } } } }, null, 2);
  }

  function roleLabel(role) { return role === 'view' ? 'View only' : 'Full access'; }

  function planLine(tier, source, checkedAt) {
    const base = {
      read: "Your plan lets a connected AI read your system. Controlling devices needs Protect; building dashboards and automations needs Genius.",
      control: "Your plan lets a connected AI read and control your system. Building needs Genius.",
      build: "Your plan lets a connected AI read, control and build.",
    }[tier] || '';
    if (source === 'cached' && checkedAt) {
      return base + ' Last checked ' + new Date(checkedAt * 1000).toLocaleDateString() + '.';
    }
    return base;
  }

  function relTime(ts, now) {
    if (!ts) return 'Never';
    const s = Math.max(0, Math.round(((now || Date.now() / 1000) - ts)));
    if (s < 60) return 'Just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' hr ago';
    if (s < 86400 * 14) return Math.floor(s / 86400) + ' days ago';
    return new Date(ts * 1000).toLocaleDateString();
  }

  function approvalHeadline(a) {
    const label = a?.label;
    if (!label || typeof label === 'string') return label || '';
    const targets = (label.targets || []).map((t) => {
      const action = label.action || '';
      if (action.endsWith(' ' + t.entity_id)) return '';
      if (t.name && action.endsWith(' ' + t.name)) return '(' + t.entity_id + ')';
      return t.name ? `${t.name} (${t.entity_id})` : t.entity_id;
    }).filter(Boolean).join(', ');
    const values = Object.entries(label.params || {}).map(([k, v]) => k.replace(/_/g, ' ') + ' ' + v).join(', ');
    return `${label.source || a.source || 'Your AI'} wants to: ${label.action || 'make a change'}${targets ? ' ' + targets : ''}${values ? ' · ' + values : ''}`;
  }


  function viewModel(st, localBusy, selectedAddress) {
    st = st || {};
    const activeKeys = (Array.isArray(st.keys) ? st.keys : []).filter((k) => !k.revoked_at);
    let mode;
    if (!st.signed_in) mode = 'signed_out';
    else if (st.status === 'degraded') mode = 'degraded';
    else if (st.status === 'on') mode = 'on';
    else if (st.status === 'needs_restart' || localBusy === 'restarting') mode = 'restarting';
    else mode = 'off';
    const addresses = Array.isArray(st.addresses) ? st.addresses : [];
    const port = st.host_port || DEFAULT_PORT;
    return {
      mode: mode,
      port: port,
      addresses: addresses,
      url: mcpUrl(addresses.includes(selectedAddress) ? selectedAddress : addresses[0], port),
      keys: activeKeys,
      canAddKey: activeKeys.length < 10,
      portStillOpen: mode !== 'on' && !!st.mapping,
      plan: planLine(st.tier, st.plan_source, st.plan_checked_at),
      approvals: Array.isArray(st.approvals) ? st.approvals : [],
      settings: st.settings || {},
    };
  }

  const pure = { HEADER_FILE_EXAMPLE, ROUTES, ENV_VAR, mcpUrl, claudeCodeMcpJson, claudeCodeCommand, exportLine, claudeDesktopJson, headerFileLine, claudeDesktopInlineJson, cursorJson, roleLabel, planLine,
                 relTime, viewModel, approvalHeadline };
  globalThis.RqConnectAi = pure;
  if (typeof document === 'undefined') return;


  function base() {
    try { if (typeof BASE === 'string') return BASE; } catch (e) {   }
    return new URL('.', window.location.href).href;
  }
  async function call(route, method, body) {
    const init = { method: method || 'GET', headers: Object.assign({ Accept: 'application/json' }, method && method !== 'GET' ? AGENT_HEADER : {}) };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    const resp = await fetch(base() + route, init);
    let data = null;
    try { data = await resp.json(); } catch (e) {   }
    if (!resp.ok) {
      const err = new Error((data && (data.message || data.error)) || ('Request failed (' + resp.status + ')'));
      err.status = resp.status;
      throw err;
    }
    return data || {};
  }


  function h(tag, props, kids) {
    const el = document.createElement(tag);
    Object.keys(props || {}).forEach((k) => {
      const v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (const c of [kids].flat(Infinity)) {
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  const btn = (label, onclick, cls, extra) => h('button', Object.assign({ type: 'button', class: 'cai-btn ' + (cls || ''), onclick: onclick, text: label }, extra || {}));

  async function copyText(text, button) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta);
      } catch (e2) { ok = false; }
    }
    if (button) {
      const old = button.textContent;
      button.textContent = ok ? 'Copied' : 'Press Ctrl+C';
      setTimeout(() => { button.textContent = old; }, 1600);
    }
  }

  const CSS = '' +
    '.cai{text-align:left;display:grid;gap:14px}' +
    '.cai-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:18px}' +
    '.cai h2{margin:0 0 6px;font-size:20px}.cai h3{margin:0 0 8px;font-size:15px}' +
    '.cai p{margin:6px 0;color:var(--muted);font-size:13px;line-height:1.55}' +
    '.cai-warn{border-color:var(--warn);background:var(--warn-bg)}.cai-warn p{color:var(--text)}' +
    '.cai-err{color:var(--error);font-size:13px;margin:8px 0}' +
    '.cai-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)}' +
    '.cai-row:last-child{border-bottom:0}.cai-grow{flex:1 1 160px;min-width:0}' +
    '.cai-name{font-size:14px;font-weight:600;color:var(--text);overflow-wrap:anywhere}' +
    '.cai-meta{font-size:12px;color:var(--muted)}' +
    '.cai-btn{min-height:42px;padding:9px 14px;border:1px solid var(--border);border-radius:8px;background:transparent;color:var(--text);font:600 13px/1 inherit;cursor:pointer}' +
    '.cai-btn:hover{border-color:var(--primary);color:var(--primary)}' +
    '.cai-btn:disabled{opacity:.5;cursor:default}' +
    '.cai-primary{background:var(--primary);border-color:var(--primary);color:#00131a}.cai-primary:hover{background:var(--primary-hover);color:#00131a}' +
    '.cai-danger{color:var(--error);border-color:var(--error)}' +
    '.cai-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}' +
    '.cai-input{width:100%;box-sizing:border-box;min-height:42px;padding:9px 10px;background:var(--bg);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:14px}' +
    '.cai-code{display:block;margin:6px 0;padding:10px;background:var(--bg);border:1px solid var(--border);border-radius:8px;color:var(--text);font:12px/1.5 "SF Mono",Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all}' +
    '.cai-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid var(--border);color:var(--muted)}' +
    '.cai-ok{color:var(--success);border-color:var(--success)}' +
    '.cai-radio{display:flex;gap:16px;flex-wrap:wrap;margin:10px 0;font-size:14px;color:var(--text)}' +
    '.cai-radio label{display:flex;align-items:center;gap:6px;min-height:32px}' +
    '.cai-check{display:flex;gap:10px;align-items:flex-start;margin:10px 0;font-size:13px;color:var(--text)}' +
    '.cai-check input{margin-top:2px}';

  function ensureCss() {
    if (document.getElementById('cai-css')) return;
    const s = document.createElement('style'); s.id = 'cai-css'; s.textContent = CSS; document.head.appendChild(s);
  }


  const S = {
    state: null, error: '', loadError: '', closing: false, busy: '', restartSince: 0, newKey: null, creating: false, createError: '',
    selectedAddress: '', confirm: '', kind: 'full', showKey: false, timer: 0, approvalTimer: 0, approvals: null, hostEl: null,
    signedOutEl: null, signedOutState: null, visible: false, generation: 0, feedbackTimers: new Set(),
    name: '', setupOpen: false, activityKey: '', drafts: {}, deciding: new Set(), decisionFeedback: [],
  };

  function sameGeneration(generation) { return generation === S.generation; }
  function current(generation) { return S.visible && sameGeneration(generation); }

  async function refresh(generation) {
    generation = generation == null ? S.generation : generation;
    if (!sameGeneration(generation)) return;
    const panelVisible = S.visible;
    try {
      const query = S.activityKey ? '?activity_key=' + encodeURIComponent(S.activityKey) : '';
      const state = await call(ROUTES.state + (panelVisible ? query : ''));
      if (!sameGeneration(generation)) return;
      if (panelVisible && S.visible) {
        S.state = state;
        if (S.state.status !== 'on' || !S.state.signed_in) {
          S.newKey = null; S.showKey = false; S.approvals = null; S.drafts = {};
          S.decisionFeedback = [];
        }
      } else {
        S.signedOutState = state;
      }
      if (panelVisible && S.visible) {
        if (S.state.reason === 'opening' || S.state.reason === 'closing') S.closing = S.state.reason === 'closing';
        S.loadError = '';
        if (S.busy === 'restarting' && (S.state.status === 'degraded' ||
            (S.closing ? S.state.status === 'off' && !S.state.mapping : S.state.status === 'on'))) S.busy = '';
        if (S.busy === 'restarting' && Date.now() - S.restartSince > RESTART_GIVE_UP_MS) {
          S.busy = ''; S.error = "ROAMiQ is taking longer than expected to come back. Reload this page in a minute.";
        }
      }
    } catch (e) {
      if (!sameGeneration(generation)) return;
      if (!S.visible) {
        S.signedOutState = null;
      } else if (S.busy === 'restarting') {
        if (Date.now() - S.restartSince > RESTART_GIVE_UP_MS) { S.busy = ''; S.error = "ROAMiQ is taking longer than expected to come back. Reload this page in a minute."; }
      } else S.loadError = e.message || "Couldn't load this. Try again.";
    }
    if (!sameGeneration(generation)) return;
    if (S.visible) {
      render();
      schedule(generation);
    } else renderSignedOutInto(S.signedOutEl);
  }

  function schedule(generation) {
    clearTimeout(S.timer);
    S.timer = 0;
    if (!current(generation) || !S.hostEl) return;
    const vm = viewModel(S.state, S.busy, S.selectedAddress);
    const poll = () => refresh(generation);
    if (vm.mode === 'restarting') S.timer = setTimeout(poll, POLL_STATE_MS);
    else S.timer = setTimeout(poll, 30000);
  }

  async function pollApprovals(generation) {
    generation = generation == null ? S.generation : generation;
    if (!sameGeneration(generation)) return;
    clearTimeout(S.approvalTimer);
    S.approvalTimer = 0;
    if (!S.hostEl || document.hidden) {
      if (current(generation)) S.approvalTimer = setTimeout(() => pollApprovals(generation), POLL_APPROVALS_MS);
      return;
    }
    if (S.state && S.state.signed_in && S.state.status === 'on') {
      try {
        const r = await call(ROUTES.approvals);
        if (!current(generation)) return;
        const next = Array.isArray(r.items) ? r.items : [];
        const hadItems = (S.approvals || S.state.approvals || []).length;
        S.approvals = next;
        if (hadItems || next.length) render();
      } catch (e) {   }
    }
    if (current(generation)) S.approvalTimer = setTimeout(() => pollApprovals(generation), POLL_APPROVALS_MS);
  }

  async function act(label, fn) {
    const generation = S.generation;
    if (!sameGeneration(generation)) return;
    S.busy = label; S.error = ''; render();
    try { await fn(generation); } catch (e) {
      if (!sameGeneration(generation)) return;
      S.error = e.message || "That didn't work. Try again.";
    }
    if (!sameGeneration(generation)) return;
    if (S.busy === label) S.busy = '';
    await refresh(generation);
  }

  const doEnable = () => act('enabling', async (generation) => {
    const r = await call(ROUTES.enable, 'POST', {});
    if (!sameGeneration(generation)) return;
    if (r && r.restarting) { S.closing = false; S.busy = 'restarting'; S.restartSince = Date.now(); }
  });
  const doDisable = (closePort) => act('disabling', async (generation) => {
    const r = await call(ROUTES.disable, 'POST', { close_port: !!closePort });
    if (!sameGeneration(generation)) return;
    if (r && r.restarting) { S.closing = true; S.busy = 'restarting'; S.restartSince = Date.now(); }
  });
  const doKill = () => act('killing', async () => { S.confirm = ''; S.newKey = null; await call(ROUTES.kill, 'POST', {}); });
  const doRevoke = (id) => act('revoking', async () => { S.confirm = ''; await call(ROUTES.keyDelete(id), 'DELETE'); });
  async function doCreate() {
    const generation = S.generation;
    if (!current(generation)) return;
    const name = (S.name || '').trim();
    if (!name || name.length > 40) { S.createError = 'Give this connection a name of 1 to 40 characters.'; render(); return; }
    S.creating = true; S.createError = ''; render();
    try {
      const r = await call(ROUTES.keys, 'POST', { name: name, role: S.kind });
      if (!current(generation)) return;
      S.newKey = { id: r.id, key: r.key, name: name, role: S.kind }; S.name = ''; S.showKey = false;
    } catch (e) {
      if (!current(generation)) return;
      S.createError = e.message || "Couldn't create the connection.";
    }
    if (!current(generation)) return;
    S.creating = false;
    await refresh(generation);
  }
  async function doDecide(id, approve) {
    const generation = S.generation;
    if (!current(generation)) return;
    if (S.deciding.has(id)) return;
    S.deciding.add(id); S.error = ''; render();
    try {
      const result = await call(ROUTES.decide(id), 'POST', { approve: !!approve });
      if (!current(generation)) return;
      const status = ['done', 'failed', 'superseded', 'cancelled', 'expired', 'declined', 'outcome_unknown', 'running'].includes(result.status)
        ? result.status : 'outcome_unknown';
      S.decisionFeedback = [{ id, label: result.label, status, reason: result.reason || '' },
        ...S.decisionFeedback.filter((entry) => entry.id !== id)].slice(0, 3);
      if (status === 'done' || status === 'declined') {
        const timer = setTimeout(() => {
          S.feedbackTimers.delete(timer);
          if (!current(generation)) return;
          S.decisionFeedback = S.decisionFeedback.filter((entry) => entry.id !== id);
          render();
        }, 6000);
        S.feedbackTimers.add(timer);
      }
    } catch (e) {
      if (!current(generation)) return;
      S.decisionFeedback = [{ id, status: 'outcome_unknown', reason: e.message || '' }, ...S.decisionFeedback.filter((entry) => entry.id !== id)].slice(0, 3);
    }
    if (!current(generation)) return;
    render();
    try {
      const r = await call(ROUTES.approvals);
      if (!current(generation)) return;
      S.approvals = r.items || [];
    } catch (e) {   }
    if (!current(generation)) return;
    S.deciding.delete(id);
    await refresh(generation);
  }

  function decisionMessage(entry) {
    const messages = {
      done: 'Your choice was completed.', failed: 'The requested action failed.',
      superseded: 'This request changed or could not be checked again. Review the new request before approving.',
      cancelled: 'This request was cancelled.', expired: 'This request expired before it could be completed.',
      declined: 'This request was declined.', outcome_unknown: 'ROAMiQ could not confirm the outcome. Check the device before trying again.',
      running: 'Your choice was accepted. The action is still running.',
    };
    return (entry.label ? approvalHeadline({ label: entry.label }) + ' — ' : '') + (messages[entry.status] || messages.outcome_unknown) + (entry.reason ? ' ' + entry.reason : '');
  }
  async function doSetting(k, v) {
    const generation = S.generation;
    if (!current(generation)) return;
    S.error = '';
    const body = {}; body[k] = v;
    try {
      const saved = await call(ROUTES.settings, 'POST', body);
      if (!current(generation)) return;
      if (Array.isArray(v) && JSON.stringify(saved.settings?.[k]) !== JSON.stringify(v)) {
        S.error = 'Some entries could not be saved. Check the names and try again.';
      } else delete S.drafts[k];
    } catch (e) {
      if (!current(generation)) return;
      S.error = e.message;
    }
    await refresh(generation);
  }


  function confirmButtons(token, label, onYes) {
    if (S.confirm !== token) return btn(label, () => { S.confirm = token; render(); }, 'cai-danger');
    return h('span', { class: 'cai-actions' }, [
      btn('Yes, ' + label.charAt(0).toLowerCase() + label.slice(1), onYes, 'cai-danger'),
      btn('Cancel', () => { S.confirm = ''; render(); }),
    ]);
  }

  function snippetBlock(title, text, note) {
    const code = h('code', { class: 'cai-code', text: text });
    const copy = btn('Copy', (e) => copyText(text, e.currentTarget));
    return h('div', null, [h('h3', { text: title }), note ? h('p', { text: note }) : null, code, copy]);
  }

  function newKeyCard(vm) {
    const k = S.newKey;
    const input = h('input', { class: 'cai-input', type: S.showKey ? 'text' : 'password', readonly: true, value: k.key, 'aria-label': 'Your new key', autocomplete: 'off' });
    return h('div', { class: 'cai-card cai-warn' }, [
      h('h3', { text: 'Copy this now. You won\'t see it again.' }),
      h('p', { text: 'Anyone with this key can use your ROAMiQ Hub from your network. Remove the connection if you lose it.' }),
      input,
      h('div', { class: 'cai-actions' }, [
        btn(S.showKey ? 'Hide' : 'Show', () => { S.showKey = !S.showKey; render(); }),
        btn('Copy key', (e) => copyText(k.key, e.currentTarget), 'cai-primary'),
      ]),
      h('h3', { text: 'Claude Code', style: 'margin-top:16px' }),
      h('p', { text: 'On your computer, set the key once, then add this to .mcp.json in your project.' }),
      snippetBlock('1. Save the key', exportLine(k.key)),
      snippetBlock('2. .mcp.json', claudeCodeMcpJson(vm.url)),
      snippetBlock('Or use one command', claudeCodeCommand(vm.url), 'This puts the key in your shell history. Use .mcp.json if you can.'),
      snippetBlock('Claude Desktop: header file', headerFileLine(k.key), 'Save this one line in a file only you can read, for example ' + HEADER_FILE_EXAMPLE + '.'),
      snippetBlock('Claude Desktop: config', claudeDesktopJson(vm.url), 'Add this to claude_desktop_config.json, then quit and reopen Claude Desktop.'),
      snippetBlock('Claude Desktop: key in the config instead', claudeDesktopInlineJson(vm.url, k.key), 'Less private. Only if you cannot use a header file.'),
      snippetBlock('Cursor', cursorJson(vm.url), 'Add this to ~/.cursor/mcp.json after step 1. Start Cursor from a shell that has the variable.'),
      h('div', { class: 'cai-actions' }, [btn('Done', () => { S.newKey = null; S.showKey = false; render(); }, 'cai-primary')]),
    ]);
  }

  function localSetup(vm) {
    return h('div', { class: 'cai-card' }, [
      btn(S.setupOpen ? 'Hide Claude Desktop setup' : 'Show Claude Desktop setup', () => {
        S.setupOpen = !S.setupOpen; render();
      }, '', { 'aria-expanded': String(S.setupOpen) }),
      S.setupOpen && [
        h('p', { text: 'Create a connection below or use a key you already saved. Install Node.js on your computer so Claude can run npx.' }),
        snippetBlock('1. Header file', headerFileLine('<your saved key>'),
          'Replace the placeholder with your key. Save the file where only you can read it.'),
        snippetBlock('2. Claude Desktop config', claudeDesktopJson(vm.url),
          'Open Settings → Developer → Edit Config. Merge roamiq into mcpServers and replace the example file path with your header file path. Fully quit and reopen Claude Desktop.'),
      ],
    ]);
  }

  function activity(id) {
    const rows = (S.state.activity || []).filter((a) => a.key === id).slice(-50).reverse();
    const open = S.activityKey === id;
    return [btn(open ? 'Hide activity' : 'Recent activity', () => {
      S.activityKey = open ? '' : id; render();
      if (!open) return refresh();
    }, '', { 'aria-expanded': String(open) }), open && (rows.length
      ? rows.map((a) => h('div', { class: 'cai-meta', text: [relTime(a.at), a.op || a.tool, a.outcome || a.status, a.code].filter(Boolean).join(' · ') }))
      : h('p', { text: 'No recent activity.' }))];
  }

  function keysCard(vm) {
    const list = vm.keys.length
      ? vm.keys.map((k) => h('div', { class: 'cai-row' }, [
          h('div', { class: 'cai-grow' }, [
            h('div', { class: 'cai-name', text: k.name || 'Unnamed' }),
            h('div', { class: 'cai-meta', text: roleLabel(k.role) + ' · Created ' + relTime(k.created_at) + ' · Last used ' + relTime(k.last_used_at) +
              (k.last_peer ? ' from ' + k.last_peer : '') }),
            k.role === 'full' && [
              h('label', { class: 'cai-check' }, [
                h('input', { type: 'checkbox', checked: k.in_chat === true, disabled: !!S.busy,
                  onchange: (e) => act('chat', () => call(ROUTES.chatApprovals(k.id), 'POST', { enabled: e.target.checked })) }),
                h('span', { text: 'Allow in-chat approvals' }),
              ]),
              h('div', { class: 'cai-meta', text: 'Only enable this for a trusted app. It can answer automatically for safe dashboard edits and simple phone messages. Changes to ROAMiQ dashboards or ROAMiQ cards always need your OK on the Hub. Locks, heaters and other moving equipment also need hub approval.' }),
            ],
            activity(k.id),
          ]),
          confirmButtons('revoke:' + k.id, 'Remove', () => doRevoke(k.id)),
        ]))
      : [h('p', { text: 'No connections yet.' })];
    const nameIn = h('input', { class: 'cai-input', type: 'text', maxlength: '40', placeholder: 'Name this connection', value: S.name,
      'aria-label': 'Name this connection', oninput: (e) => { S.name = e.target.value; } });
    const radio = (val, label) => h('label', null, [
      h('input', Object.assign({ type: 'radio', name: 'cai-role', value: val, onchange: () => { S.kind = val; } }, S.kind === val ? { checked: true } : {})), label]);
    const form = vm.canAddKey
      ? h('div', null, [nameIn, h('div', { class: 'cai-radio' }, [radio('full', 'Full access'), radio('view', 'View only')]),
          btn(S.creating ? 'Creating...' : 'Create', doCreate, 'cai-primary', S.creating ? { disabled: true } : {}),
          S.createError ? h('div', { class: 'cai-err', role: 'alert', text: S.createError }) : null])
      : h('p', { text: 'You can have up to 10 connections. Remove one to add another.' });
    return h('div', { class: 'cai-card' }, [h('h3', { text: 'Connections' }), h('div', null, list), h('div', { style: 'margin-top:12px' }, [form])]);
  }

  function approvalsCard(vm) {
    const items = S.approvals || vm.approvals;
    const feedback = S.decisionFeedback.length ? h('div', { class: 'cai-card cai-warn', role: 'status', 'aria-label': 'Approval results' }, [
      h('h3', { text: 'Approval results' }),
      S.decisionFeedback.map((entry) => h('p', { text: decisionMessage(entry) })),
      btn('Dismiss results', () => { S.decisionFeedback = []; render(); }),
    ]) : null;
    if (!items || !items.length) return feedback;
    return [feedback, h('div', { class: 'cai-card cai-warn', role: 'region', 'aria-label': 'Waiting for your OK' }, [
      h('h3', { text: 'Waiting for your OK' }),
      items.map((a) => h('div', { class: 'cai-row' }, [
        h('div', { class: 'cai-grow' }, [
          h('div', { class: 'cai-name', text: approvalHeadline(a) }),
          a.label?.quoted ? h('div', { class: 'cai-meta', text: '“' + String(a.label.quoted) + '”' }) : null,
          [].concat(a.lines || a.label?.lines || []).map((l) => h('div', { class: 'cai-meta', text: String(l) })),
          (a.unchecked || a.label?.unchecked) ? h('div', { class: 'cai-meta', text: "ROAMiQ couldn't check every step of this." }) : null,
          a.expires_in_s != null ? h('div', { class: 'cai-meta', text: 'Expires in ' + Math.max(1, Math.round(a.expires_in_s / 60)) + ' min' }) : null,
        ]),
        h('span', { class: 'cai-actions', style: 'margin:0' }, [
          btn('Approve', () => doDecide(a.id, true), 'cai-primary', S.deciding.has(a.id) ? { disabled: true } : {}), btn('Not now', () => doDecide(a.id, false), '', S.deciding.has(a.id) ? { disabled: true } : {}),
        ]),
      ])),
    ])];
  }

  function namesField(settings, key, title, hint) {
    const value = S.drafts[key] ?? (settings[key] || []).join(', ');
    const field = h('input', { class: 'cai-input', type: 'text', 'aria-label': title, value,
      oninput: (e) => { S.drafts[key] = e.target.value; } });
    return [h('h3', { text: title }), h('p', { text: hint }), field, btn('Save ' + title.toLowerCase(), () => {
      const names = [...new Set((S.drafts[key] ?? value).toLowerCase().split(/[,\s]+/).filter(Boolean))];
      const valid = key === 'hostnames'
        ? /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$|^[0-9a-f:.]{2,45}$/
        : /^mobile_app_[a-z0-9_]+$/;
      if (names.length > 10 || names.some((name) => !valid.test(name))) {
        S.error = 'Enter up to 10 valid names separated by commas.'; render(); return;
      }
      return doSetting(key, names);
    })];
  }

  function settingsCard(vm) {
    const s = vm.settings;
    const box = (k, label) => h('label', { class: 'cai-check' }, [
      h('input', Object.assign({ type: 'checkbox', onchange: (e) => doSetting(k, e.target.checked) }, s[k] ? { checked: true } : {})), h('span', { text: label })]);
    return h('div', { class: 'cai-card' }, [
      h('h3', { text: 'Alerts' }),
      box('notify', 'Show a notification on my ROAMiQ Hub when my AI needs an OK'),
      namesField(s, 'push_actions', 'Phone alerts', 'Enter phone notification names, such as mobile_app_my_phone. Separate names with commas.'),
      namesField(s, 'hostnames', 'Hostnames', 'Add local hub names you use to connect, such as hub.local. Leave out the scheme and port.'),
      h('p', { text: s.share_reports === false ? 'Problem reporting is off.' :
        'ROAMiQ support receives redacted problem reports automatically.' }),
    ]);
  }

  function offCard(vm, busy) {
    return h('div', { class: 'cai-card' }, [
      h('p', { text: 'Works on your ROAMiQ network only. Remote access pauses for about a minute while it turns on.' }),
      h('div', { class: 'cai-actions' }, [btn(busy ? 'Turning on...' : 'Turn on', doEnable, 'cai-primary', busy ? { disabled: true } : {})]),
      vm.portStillOpen ? h('div', { class: 'cai-actions' }, [btn('Close the port', () => doDisable(true))]) : null,
    ]);
  }

  function restartingCard() {
    return h('div', { class: 'cai-card', role: 'status' }, [
      h('h3', { text: S.closing ? 'Closing the port...' : 'Turning on...' }),
      h('p', { text: 'The ROAMiQ Cloud app is restarting. This takes about a minute. This page updates by itself.' }),
    ]);
  }

  function onCard(vm) {
    return h('div', { class: 'cai-card' }, [
      h('div', { class: 'cai-row' }, [h('div', { class: 'cai-grow' }, [h('div', { class: 'cai-name', text: 'On' }),
        h('div', { class: 'cai-meta', text: 'Address' })]), h('span', { class: 'cai-pill cai-ok', text: 'Port ' + vm.port })]),
      vm.addresses.length > 1 && h('select', {
        class: 'cai-input', 'aria-label': 'Address for setup instructions',
        onchange: (event) => { S.selectedAddress = event.target.value; render(); },
      }, vm.addresses.map((address) => h('option', {
        value: address, text: address, selected: address === S.selectedAddress,
      }))),
      h('code', { class: 'cai-code', text: vm.url }),
      h('p', { text: 'For Claude Desktop, use Settings → Developer → Edit Config and the local setup below. Claude’s Add custom connector requires a public HTTPS server and cannot use this local address.' }),
      h('p', { text: 'To use it away from your rig, connect through Tailscale or your own VPN. Never open this port on your router.' }),
      h('div', { class: 'cai-actions' }, [btn('Turn off', () => doDisable(false))]),
    ]);
  }

  function degradedCard() {
    if (S.state.reason === 'restart_failed') {
      return h('div', { class: 'cai-card cai-warn', role: 'alert' }, [
        h('h3', { text: 'The ROAMiQ Cloud app could not restart' }),
        h('p', { text: 'The port change is still pending. Retry the restart to finish.' }),
        btn('Retry restart', S.state.wanted ? doEnable : () => doDisable(true)),
      ]);
    }
    return h('div', { class: 'cai-card cai-warn', role: 'alert' }, [
      h('h3', { text: 'Connect your AI is paused' }),
      h('p', { text: 'Something else on your ROAMiQ Hub is using the port this needs. Contact ROAMiQ support.' }),
    ]);
  }

  function killCard(vm) {
    return h('div', { class: 'cai-card' }, [
      h('h3', { text: 'Turn everything off' }),
      h('p', { text: 'Turns this off and removes every connection right away.' }),
      confirmButtons('kill', 'Turn off and remove all', doKill),
    ]);
  }

  function renderInto(host) {
    if (!host) return;
    const vm = viewModel(S.state, S.busy, S.selectedAddress);
    const kids = [h('h2', { text: 'Connect your AI' }),
      h('p', { text: 'Use your own AI assistant, like Claude Desktop, Claude Code or Cursor, with your ROAMiQ Hub. Changes to ROAMiQ dashboards and ROAMiQ cards always need your OK on the Hub.' })];
    if (!S.state) {
      kids.push(h('p', { role: 'status', text: S.error || S.loadError || 'Loading...' }));
    } else {
      if (S.error || S.loadError) kids.push(h('div', { class: 'cai-err', role: 'alert', text: S.error || S.loadError }));
      if (vm.plan) kids.push(h('p', { text: vm.plan }));
      if (vm.mode === 'signed_out') {
        kids.push(h('div', { class: 'cai-card' }, [h('p', { text: 'Connect your AI was turned off when this ROAMiQ Hub signed out.' })]));
      } else if (vm.mode === 'off') kids.push(offCard(vm, S.busy === 'enabling'));
      else if (vm.mode === 'restarting') kids.push(restartingCard());
      else if (vm.mode === 'degraded') kids.push(degradedCard());
      else {
        kids.push(onCard(vm));
        const ap = approvalsCard(vm); if (ap) kids.push(ap);
        if (S.newKey) kids.push(newKeyCard(vm));
        else kids.push(localSetup(vm));
        kids.push(keysCard(vm));
        kids.push(settingsCard(vm));
      }
      if (vm.mode !== 'signed_out') kids.push(killCard(vm));
    }
    host.replaceChildren(h('div', { class: 'cai' }, kids));
  }


  function renderSignedOutInto(host) {
    if (!host) return;
    const st = S.signedOutState;
    if (!st) { host.replaceChildren(); return; }
    const vm = viewModel(st, '');
    const kids = [h('p', { text: 'Connect your AI was turned off when this ROAMiQ Hub signed out.' })];
    if (st.mapping) kids.push(h('div', { class: 'cai-actions' }, [btn('Close the port', () => doDisable(true))]));
    kids.push(h('div', { class: 'cai-actions' }, [confirmButtons('kill', 'Turn off and remove all', doKill)]));
    if (S.error) kids.push(h('div', { class: 'cai-err', role: 'alert', text: S.error }));
    host.replaceChildren(h('div', { class: 'cai' }, [h('div', { class: 'cai-card' }, [h('h3', { text: 'Connect your AI' })].concat(kids))]));
  }

  function render() {
    const active = S.visible && S.hostEl?.contains?.(document.activeElement) ? document.activeElement : null;
    const focusLabel = active?.getAttribute?.('aria-label');
    const selection = active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    if (S.visible) renderInto(S.hostEl);
    renderSignedOutInto(S.signedOutEl);
    if (S.visible && focusLabel && active !== document.body) {
      const replacement = Array.from(S.hostEl.querySelectorAll('[aria-label]'))
        .find((el) => el.getAttribute('aria-label') === focusLabel);
      if (replacement) {
        replacement.focus();
        if (selection && typeof replacement.setSelectionRange === 'function') replacement.setSelectionRange(selection[0], selection[1]);
      }
    }
  }


  function show() {
    ensureCss();
    S.hostEl = document.getElementById('connect-ai-panel-body');
    S.visible = true;
    const generation = ++S.generation;
    clearTimeout(S.timer); clearTimeout(S.approvalTimer);
    S.timer = 0; S.approvalTimer = 0;
    render();
    void refresh(generation);
    void pollApprovals(generation);
  }
  function hide() {
    S.visible = false;
    S.generation += 1;
    clearTimeout(S.timer); clearTimeout(S.approvalTimer);
    S.timer = 0; S.approvalTimer = 0;
    for (const timer of S.feedbackTimers) clearTimeout(timer);
    S.feedbackTimers.clear();
    S.state = null; S.approvals = null; S.busy = ''; S.loadError = ''; S.error = '';
    S.drafts = {}; S.name = ''; S.setupOpen = false; S.activityKey = ''; S.createError = '';
    S.creating = false; S.newKey = null; S.showKey = false; S.confirm = ''; S.deciding.clear(); S.decisionFeedback = [];
    if (S.hostEl) S.hostEl.replaceChildren();
  }
  async function renderSignedOut() {
    ensureCss();
    S.signedOutEl = document.getElementById('connect-ai-signedout');
    try { S.signedOutState = await call(ROUTES.state); } catch (e) { S.signedOutState = null; }
    render();
  }

  globalThis.rqConnectAi = { show: show, hide: hide, renderSignedOut: renderSignedOut };
})();
