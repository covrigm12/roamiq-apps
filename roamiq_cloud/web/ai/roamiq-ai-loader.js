







const FLOAT = 'roamiq-ai-float';
const CONSOLE = 'roamiq-ai-console-card';
const CARD_URL = './roamiq-ai-agent-card.js?v=__VERSION__';
const appHass = () => document.querySelector('home-assistant')?.hass;
const float = () => document.querySelector(FLOAT) || document.body.appendChild(document.createElement(FLOAT));



if (!customElements.get('roamiq-ai-card')) {
  customElements.define('roamiq-ai-card', class extends HTMLElement {
    setConfig() { this.style.display = 'none'; }
    getCardSize() { return 0; }
  });
}



const APP_SCREENS = /^\/(config|hassio|developer-tools|profile)(\/|$)/;
function appScreen() {
  const where = globalThis.location || {};
  return APP_SCREENS.test(where.pathname || '') || /[?&]edit=1(&|$)/.test(where.search || '');
}



function onScreen() {
  const roots = [document];
  let editing = false;
  for (let i = 0; i < roots.length; i++) {
    if (roots[i].querySelector(CONSOLE)) return { console: true, editing };
    for (const el of roots[i].querySelectorAll('*')) {
      if (el.localName === 'hui-root' && el.lovelace?.editMode) editing = true;
      if (el.shadowRoot) roots.push(el.shadowRoot);
    }
  }
  return { console: false, editing };
}
function stayOff() {
  if (appScreen()) return true;
  const screen = onScreen();
  return screen.console || screen.editing;
}

let card = null;
let level = null;
let levelAt = 0;
let wanted = false;
let floatShown = false;
let button = null;
let busy = null;
let warned = false;



const HOME = { right: '20px', bottom: 'calc(20px + env(safe-area-inset-bottom))' };
let place = null;

function render() {
  if (wanted && !button) {
    button = document.createElement('button');
    button.setAttribute('aria-label', 'Ask ROAMiQ AI');
    button.title = 'Ask ROAMiQ AI';
    Object.assign(button.style, {
      position: 'fixed', ...HOME, zIndex: 98,
      width: '56px', height: '56px', borderRadius: '50%', border: 'none', cursor: 'pointer',
      background: 'radial-gradient(circle at 35% 35%, #7fe0ff, #00bfff 55%, #0077aa)',
      boxShadow: '0 4px 18px rgba(0,0,0,.3)',
    });
    document.body.appendChild(button);


    place = card?.dockable?.(button, HOME) || null;
    button.onclick = () => { const f = float(); f.hass = appHass(); f.open(); };
  }
  if (!button) return;
  const show = wanted && !floatShown;
  if (show && button.style.display === 'none') { button.style.display = ''; place?.(); }
  else button.style.display = show ? '' : 'none';
}

async function check() {
  const hass = appHass();
  if (!hass) return;

  const f = document.querySelector(FLOAT);
  if (f && f._hass !== hass) f.hass = hass;
  if (stayOff()) { wanted = false; return render(); }
  card ||= await import(CARD_URL);

  const age = Date.now() - levelAt;
  if (level === null || age > 10 * 60 * 1000 || (level === 'none' && age > 60 * 1000)) {
    level = await card.agentLevel(hass);
    levelAt = Date.now();
  }

  wanted = level !== 'none' && !stayOff();
  render();
}


function sync() {
  busy ||= check()
    .catch((e) => { if (!warned) console.warn('ROAMiQ AI:', e); warned = true; })
    .finally(() => { busy = null; });
  return busy;
}





const APPROVAL_POLL = 10 * 1000;
const APPROVAL_OFF_POLL = 5 * 60 * 1000;
let approvalsNext = 0;
let approvalsBusy = false;
let approvalBox = null;
const deciding = new Set();
const decisionErrors = new Set();
const decisionResults = new Map();
let shownApprovals = [];

function showDecision(item, status, reason, hass) {
  decisionResults.set(item.id, { label: item.label, status, reason });
  while (decisionResults.size > 3) decisionResults.delete(decisionResults.keys().next().value);
  drawApprovals(shownApprovals.filter((a) => a.id !== item.id || decisionErrors.has(item.id)), hass);
  if (status === 'done' || status === 'declined') {
    setTimeout(() => {
      if (decisionResults.delete(item.id)) drawApprovals(shownApprovals, hass);
    }, 6000);
  }
}

function decisionMessage(result) {
  const messages = {
    done: 'Your choice was completed.', failed: 'The requested action failed.',
    superseded: 'This request changed or could not be checked again. Review the new request before approving.',
    cancelled: 'This request was cancelled.', expired: 'This request expired before it could be completed.',
    declined: 'This request was declined.', outcome_unknown: 'ROAMiQ could not confirm the outcome. Check the device before trying again.',
    running: 'Your choice was accepted. The action is still running.',
  };
  const action = result.label?.action;
  return (action ? action + ' — ' : '') + (messages[result.status] || messages.outcome_unknown) + (result.reason ? ' ' + result.reason : '');
}

function approvalText(item) {
  const label = item.label || {};
  const targets = (label.targets || []).map((t) => {
    const action = label.action || '';
    if (action.endsWith(' ' + t.entity_id)) return '';
    if (t.name && action.endsWith(' ' + t.name)) return '(' + t.entity_id + ')';
    return t.name ? `${t.name} (${t.entity_id})` : t.entity_id;
  }).filter(Boolean).join(', ');
  const values = Object.entries(label.params || {}).map(([k, v]) => k.replace(/_/g, ' ') + ' ' + v).join(', ');
  return `${label.source || 'Your AI'} wants to: ${label.action || 'make a change'}${targets ? ' ' + targets : ''}${values ? ' · ' + values : ''}`;
}

function drawApprovals(items, hass) {
  shownApprovals = items;
  if (!items.length && !decisionResults.size) { approvalBox?.remove(); approvalBox = null; return; }
  if (!approvalBox) {
    approvalBox = document.createElement('div');
    approvalBox.setAttribute('role', 'alertdialog');
    approvalBox.setAttribute('aria-label', 'Your AI needs your OK');
    Object.assign(approvalBox.style, {
      position: 'fixed', left: '16px', right: '16px', bottom: 'calc(88px + env(safe-area-inset-bottom))', zIndex: 99,
      maxWidth: '420px', maxHeight: '65vh', overflowY: 'auto', margin: '0 auto', display: 'grid', gap: '8px',
    });
    document.body.appendChild(approvalBox);
  }
  approvalBox.setAttribute('role', items.length ? 'alertdialog' : 'status');
  approvalBox.setAttribute('aria-label', items.length ? 'Your AI needs your OK' : 'Approval results');
  const cards = items.map((item) => {
    const card = document.createElement('div');
    Object.assign(card.style, {
      background: 'var(--card-background-color, #fff)', color: 'var(--primary-text-color, #111)', borderRadius: '12px',
      boxShadow: '0 4px 18px rgba(0,0,0,.3)', padding: '12px 14px', font: '14px/1.4 system-ui, sans-serif',
    });
    const title = document.createElement('div');
    title.style.fontWeight = '600';
    title.textContent = approvalText(item);
    card.appendChild(title);
    const label = item.label || {};
    if (label.quoted) {
      const q = document.createElement('div');
      q.textContent = `“${label.quoted}”`;
      card.appendChild(q);
    }
    for (const line of (item.lines || label.lines || []).slice(0, 6)) {
      const l = document.createElement('div');
      l.style.opacity = '.8';
      l.textContent = line;
      card.appendChild(l);
    }
    if (item.unchecked || label.unchecked) {
      const u = document.createElement('div');
      u.style.color = 'var(--warning-color, #b26a00)';
      u.textContent = "ROAMiQ couldn't check every step of this.";
      card.appendChild(u);
    }
    const feedback = document.createElement('div');
    feedback.setAttribute('role', 'status');
    const retry = "Couldn't confirm your choice. Check whether it's still pending before trying again.";
    if (decisionErrors.has(item.id)) feedback.textContent = retry;
    card.appendChild(feedback);
    const row = document.createElement('div');
    Object.assign(row.style, { display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '6px' });
    const make = (text, approve) => {
      const b = document.createElement('button');
      b.textContent = text;
      Object.assign(b.style, { border: 'none', borderRadius: '8px', padding: '8px 14px', cursor: 'pointer', font: 'inherit',
        background: approve ? 'var(--primary-color, #00a0e0)' : 'transparent', color: approve ? '#fff' : 'inherit' });
      b.disabled = deciding.has(item.id);
      b.onclick = async () => {
        if (deciding.has(item.id)) return;
        deciding.add(item.id);
        decisionErrors.delete(item.id);
        feedback.textContent = '';
        row.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        try {
          const response = await card_.agentFetch(hass, `/api/connect-ai/approvals/${encodeURIComponent(item.id)}`,
            { method: 'POST', body: JSON.stringify({ approve }) });
          if (!response.ok) throw new Error('Decision failed');
          let result = null;
          try { result = await response.json(); } catch (_) {   }
          const statuses = ['done', 'failed', 'superseded', 'cancelled', 'expired', 'declined', 'outcome_unknown', 'running'];
          decisionErrors.delete(item.id);
          showDecision(item, statuses.includes(result?.status) ? result.status : 'outcome_unknown', result?.reason, hass);
        } catch (e) {
          decisionErrors.add(item.id);
          feedback.textContent = retry;
          row.querySelectorAll('button').forEach((x) => { x.disabled = false; });
        } finally {
          deciding.delete(item.id);
        if (decisionErrors.has(item.id)) showDecision(item, 'outcome_unknown', '', hass);
        }
        approvalsNext = 0;
        watchApprovals();
      };
      return b;
    };
    row.append(make('Not now', false), make('Approve', true));
    card.appendChild(row);
    return card;
  });
  if (decisionResults.size) {
    const resultCard = document.createElement('div');
    Object.assign(resultCard.style, { background: 'var(--card-background-color, #fff)', color: 'var(--primary-text-color, #111)', borderRadius: '12px',
      boxShadow: '0 4px 18px rgba(0,0,0,.3)', padding: '12px 14px', font: '14px/1.4 system-ui, sans-serif' });
    resultCard.setAttribute('role', 'status');
    const heading = document.createElement('div'); heading.style.fontWeight = '600'; heading.textContent = 'Approval results'; resultCard.appendChild(heading);
    for (const result of decisionResults.values()) { const line = document.createElement('div'); line.textContent = decisionMessage(result); resultCard.appendChild(line); }
    const dismiss = document.createElement('button');
    dismiss.textContent = 'Dismiss results';
    Object.assign(dismiss.style, { marginTop: '8px', padding: '8px', cursor: 'pointer', font: 'inherit' });
    dismiss.onclick = () => { decisionResults.clear(); drawApprovals(shownApprovals, hass); };
    resultCard.appendChild(dismiss);
    cards.unshift(resultCard);
  }
  approvalBox.replaceChildren(...cards);
}

let card_ = null;
async function watchApprovals() {
  const hass = appHass();
  if (!hass?.user?.is_admin) {
    decisionErrors.clear();
    decisionResults.clear();
    drawApprovals([], hass);
    return;
  }
  if (document.visibilityState === 'hidden' || approvalsBusy || Date.now() < approvalsNext) return;
  approvalsBusy = true;
  try {
    card_ ||= card || await import(CARD_URL);
    const response = await card_.agentFetch(hass, '/api/connect-ai/approvals');
    const data = response.ok ? await response.json() : null;
    if (!response.ok && response.status !== 404) {
      approvalsNext = Date.now() + APPROVAL_POLL;
      return;
    }
    if (!data || data.on === false) {
      approvalsNext = Date.now() + (response.status === 404 || data?.on === false ? APPROVAL_OFF_POLL : APPROVAL_POLL);
      decisionResults.clear();
      decisionErrors.clear();
      drawApprovals([], hass);
      return;
    }
    approvalsNext = Date.now() + APPROVAL_POLL;
    const pending = (data.items || []).filter((i) => i && i.id);
    for (const id of decisionErrors) if (!pending.some((item) => item.id === id)) decisionErrors.delete(id);
    drawApprovals(pending, hass);
  } catch (e) {
    approvalsNext = Date.now() + APPROVAL_POLL;
  } finally {
    approvalsBusy = false;
  }
}


if (!window.__roamiqAiLoader) {
  window.__roamiqAiLoader = { sync, watchApprovals };
  addEventListener(FLOAT, (e) => { floatShown = !!e.detail?.visible; render(); });

  addEventListener('location-changed', () => { setTimeout(sync, 300); setTimeout(sync, 1500); });

  setInterval(() => { sync(); watchApprovals(); }, 2000);
  sync();
  addEventListener('visibilitychange', () => { approvalsNext = 0; watchApprovals(); });
  watchApprovals();
}
