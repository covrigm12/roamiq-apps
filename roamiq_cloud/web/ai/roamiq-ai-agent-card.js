


const STREAM = 'application/x-roamiq-stream';
const KEY = 'roamiq-ai-agent:conversation';
const PRACTICE = 'roamiq-ai-agent:practice';
const OFFLINE = 'Couldn\'t reach ROAMiQ AI. Check your connection and try again.';
const RETRYING = 'Couldn\'t reach your hub, retrying…';
const NOT_SENT = 'Not sent, tap to resend';
const RETRIES = 5;
const SEE_ASK = 'Allow ROAMiQ AI to see your screen? It checks its work on this page only.';

function uuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID().replace(/-/g, '');

  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function load(key) { try { return localStorage.getItem(key); } catch { return null; } }








const BROWSER_DROP = /^(load failed|failed to fetch|network ?error|the network connection was lost\.?|networkerror when attempting to fetch resource\.?|the internet connection appears to be offline\.?|cancell?ed)$/i;
export function dropped(e) {
  if (!e || typeof e !== 'object') return true;
  if (e.hub || e.offline) return false;
  if (e.dropped || e.name === 'AbortError' || e.name === 'NetworkError') return true;
  const message = String(e.message || '');

  if (e instanceof Error && e.name !== 'Error') return BROWSER_DROP.test(message.trim());
  return /load failed|failed to fetch|network|connection|cancel|abort|timed? ?out|offline|fetch|body|stream/i.test(message);
}

export function net(promise) {
  return promise.catch((e) => {
    if (e && typeof e === 'object') { try { e.dropped = true; return Promise.reject(e); } catch {   } }
    return Promise.reject(Object.assign(new Error(String(e?.message ?? e ?? 'dropped')), { dropped: true }));
  });
}

export function said(e, fallback) { return !dropped(e) && e?.message ? e.message : fallback; }


export function arrived(data, sent) {
  if (Array.isArray(data?.client_ids)) return !!sent.clientId && data.client_ids.includes(sent.clientId);
  const users = (data?.messages || []).filter((m) => m.role === 'user');
  return !!sent.text && users[users.length - 1]?.text === sent.text;
}

function when(seconds) {
  if (!seconds) return '';
  const d = new Date(seconds * 1000), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86400000);
  if (days === 0) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    let side = 1568;
    for (let quality = 0.85; ; quality -= 0.15, side = Math.round(side * 0.8)) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * scale)), height: Math.max(1, Math.round(img.naturalHeight * scale)) });
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', Math.max(0.4, quality)));
      if (blob && (blob.size <= 380 * 1024 || side < 400)) return blob;
    }
  } finally { URL.revokeObjectURL(url); }
}




const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v));
function findCards(configs) {
  const wanted = new Set(configs.map(canon)), found = [];
  const start = document.querySelector('home-assistant');
  if (!start || !wanted.size) return found;
  const stack = [start.shadowRoot || start];
  let seen = 0;
  while (stack.length && seen < 20000) {
    const node = stack.pop(); seen += 1;
    for (const child of node.children || []) {
      const cfg = child.config ?? child._config;
      if (cfg && typeof cfg === 'object' && cfg.type && wanted.has(canon(cfg))) {
        const box = child.getBoundingClientRect();
        if (box.width && box.height) { found.push(child); continue; }
      }
      if (child.shadowRoot) stack.push(child.shadowRoot);
      stack.push(child);
    }
  }
  return found;
}
function onDashboard(change) {
  return location.pathname.split('/')[1] === (change.url_path || 'lovelace');
}

function highlightChange(change, tries = 6) {
  if (!change || !onDashboard(change)) return;
  const configs = (change.cards || []).map((c) => c.config).filter(Boolean);
  const cards = findCards(configs);
  if (!cards.length) { if (tries > 0) setTimeout(() => highlightChange(change, tries - 1), 700); return; }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cards[0].scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  for (const [i, card] of cards.entries()) {
    const ring = document.createElement('div');
    ring.setAttribute('role', 'status');
    ring.style.cssText = 'position:fixed;z-index:7;pointer-events:none;border:2px solid #00bfff;border-radius:14px;'
      + 'box-shadow:0 0 0 4px rgba(0,191,255,.25),0 0 24px rgba(0,191,255,.55);transition:opacity .6s';
    if (i === 0) {
      const tag = document.createElement('div');
      tag.textContent = `✦ ${change.summary}`;
      tag.style.cssText = 'position:absolute;left:8px;top:-14px;max-width:min(420px,80vw);padding:4px 10px;border-radius:12px;'
        + 'background:#00bfff;color:#00222e;font:600 12px/1.3 Roboto,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      ring.appendChild(tag);
    }
    document.body.appendChild(ring);
    const until = Date.now() + 8000;
    const place = () => {
      if (!ring.isConnected) return;
      const r = card.getBoundingClientRect();
      Object.assign(ring.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
      if (Date.now() < until) requestAnimationFrame(place);
      else { ring.style.opacity = '0'; setTimeout(() => ring.remove(), 700); }
    };
    place();
  }
}

function showChange(change) {
  const view = /^views\/(\d+)/.exec(change.cards?.[0]?.path || '')?.[1];
  const path = `/${change.url_path || 'lovelace'}${view !== undefined ? `/${view}` : ''}`;
  if (location.pathname !== path) {
    history.pushState(null, '', path);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }
  setTimeout(() => highlightChange(change), 600);
}



function findDeep(selector, from = document.querySelector('home-assistant'), limit = 3000) {
  if (!from) return null;
  const queue = [from.shadowRoot || from]; let n = 0;
  while (queue.length && n < limit) {
    const node = queue.shift(); n += 1;
    const hit = node.querySelector?.(selector); if (hit) return hit;
    for (const el of node.querySelectorAll?.('*') || []) if (el.shadowRoot) queue.push(el.shadowRoot);
  }
  return null;
}
function allDeep(selector, from, max = 60) {
  const out = []; if (!from) return out;
  const queue = [from.shadowRoot || from]; let n = 0;
  while (queue.length && n < 4000 && out.length < max) {
    const node = queue.shift(); n += 1;
    for (const el of node.querySelectorAll?.('*') || []) {
      if (el.matches(selector) && out.length < max) out.push(el);
      if (el.shadowRoot) queue.push(el.shadowRoot);
    }
  }
  return out;
}

function configPath(config, card) {
  const want = canon(card); let found = null;
  const walk = (node, path) => {
    if (found || !node || typeof node !== 'object') return;
    if (path.length && canon(node) === want) { found = path.join('/'); return; }
    for (const key of ['views', 'sections', 'cards']) {
      if (Array.isArray(node[key])) node[key].forEach((child, i) => walk(child, [...path, key, i]));
    }
  };
  walk(config, []);
  return found;
}
const cardTitle = (cfg, hass) => String(cfg?.name || cfg?.title || cfg?.heading || hass?.states?.[cfg?.entity]?.attributes?.friendly_name
  || (cfg?.type || 'card').replace(/^custom:/, '')).slice(0, 80);

let lastTap = null;
if (!window.__roamiqAiTaps) {
  window.__roamiqAiTaps = true;
  document.addEventListener('pointerdown', (e) => {
    const path = e.composedPath();
    if (path.some((el) => el.tagName === 'ROAMIQ-AI-FLOAT' || el.tagName === 'ROAMIQ-AI-AGENT-CARD')) return;
    const card = path.find((el) => el.tagName === 'HUI-CARD' && el.config?.type)
      || path.find((el) => (el.config ?? el._config)?.type && el.getBoundingClientRect?.().width);
    if (card) lastTap = { at: Date.now(), page: location.pathname, config: card.config ?? card._config };
  }, true);
}
const PRIVATE_PAGES = /^\/(config|developer-tools|hassio|map|profile|history|logbook|media-browser)(\/|$)/;
function screenInfo(hass) {
  const parts = location.pathname.split('/').filter(Boolean);
  const key = parts[0] || 'lovelace', panel = hass?.panels?.[key];
  const out = { path: location.pathname, dashboard: String(panel?.title || (key === 'lovelace' ? 'Overview' : key.replace(/[-_]/g, ' '))).slice(0, 80) };
  if (PRIVATE_PAGES.test(location.pathname)) return out;
  const config = findDeep('ha-panel-lovelace')?.lovelace?.config;
  if (Array.isArray(config?.views) && config.views.length) {
    let i = config.views.findIndex((v) => v.path && v.path === parts[1]);
    if (i < 0) i = /^\d+$/.test(parts[1] || '') ? Number(parts[1]) : 0;
    const view = config.views[i];
    if (view) { out.view = String(view.title || view.path || '').slice(0, 80); out.view_index = i; }
  }
  if (lastTap && Date.now() - lastTap.at < 2 * 60 * 1000 && lastTap.page === location.pathname) {
    const at = config ? configPath(config, lastTap.config) : null;
    out.tapped = { title: cardTitle(lastTap.config, hass), type: String(lastTap.config.type || '').slice(0, 60), ...(at ? { path: at } : {}) };
  }
  return out;
}
const SECRET = /(?:bearer\s+\S+|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|(?:password|token|secret|api.?key)\s*[:=]\s*\S+)/gi;
const redact = (value) => String(value ?? '').replace(SECRET, '[private]').replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]');

function deepText(root, limit = 300) {
  const out = []; let size = 0;
  const walk = (node) => {
    if (size >= limit) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const t = redact(node.textContent).replace(/\s+/g, ' ').trim();
      if (t) { out.push(t); size += t.length + 1; }
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches('input,textarea,select,script,style,iframe,video,canvas,img,[aria-hidden="true"]')) return;
      const s = getComputedStyle(node);
      if (s.display === 'none' || s.visibility === 'hidden') return;
    }
    if (node.shadowRoot) walk(node.shadowRoot);
    if (node.tagName === 'SLOT') { for (const c of node.assignedNodes({ flatten: true })) walk(c); return; }
    for (const c of node.childNodes || []) walk(c);
  };
  walk(root);
  return out.join(' ').slice(0, limit);
}

async function cardBackground(card) {
  const layers = [card, ...allDeep('ha-card, ha-card > *, .card, .bg, [style*="background"]', card, 12)];
  for (const el of layers) {
    const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(el).backgroundImage || '');
    if (!m) continue;
    const loaded = await new Promise((ok) => {
      const img = new Image(); const t = setTimeout(() => ok(null), 1500);
      img.onload = () => { clearTimeout(t); ok(img.naturalWidth > 0); }; img.onerror = () => { clearTimeout(t); ok(false); };
      img.src = m[1];
    });
    return { url: m[1].startsWith('data:') ? '(inline image)' : m[1].slice(0, 300), loaded };
  }
  return null;
}


async function readScreen(hass) {
  if (PRIVATE_PAGES.test(location.pathname)) throw new Error('This screen stays private (settings, maps and history are never read).');
  const panel = findDeep('ha-panel-lovelace');
  if (!panel) throw new Error('This screen isn\'t a dashboard.');
  const config = panel.lovelace?.config;
  const vw = innerWidth, vh = innerHeight;
  const cards = [];
  for (const el of allDeep('hui-card', panel, 40)) {
    const cfg = el.config; if (!cfg?.type) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const type = String(cfg.type);
    const media = /camera|picture-glance|map|iframe|webpage|media/i.test(type);
    const surface = findDeep('ha-card', el, 200) || el;
    const style = getComputedStyle(surface);
    const row = { path: config ? configPath(config, cfg) : null, type, title: cardTitle(cfg, hass),
      box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      on_screen: r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw,
      error: !!findDeep('hui-error-card', el, 200) || type === 'error',
      font: style.fontFamily.slice(0, 120), text_color: style.color, background_color: style.backgroundColor };
    if (media) row.text = '(camera or map: hidden)';
    else { row.text = deepText(el); row.background = cardBackground(el); }
    cards.push(row);
  }
  for (const row of cards) if (row.background) row.background = await row.background;
  return { page: location.pathname, view: screenInfo(hass).view || null, cards };
}

function save(key, value) { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch {   } }

class RoamiqAiAgentCard extends HTMLElement {
  setConfig(config) { this.config = config || {}; }
  getCardSize() { return 8; }
  set hass(hass) {
    this._hass = hass;
    if (!this._built) {
      this._built = true; this.build();

      if (this.embedded && !this.floating) requestAnimationFrame(() => this.input.focus());
      this.restore().then(() => this.askSeed());

      agentLevel(hass).then(() => { const clip = this.shadowRoot?.querySelector('.attach'); if (clip) clip.style.display = agentAdmin ? '' : 'none'; });
    }
  }

  set seed(text) { this._seed = text || ''; if (this._built) this.askSeed(); }
  askSeed() {
    const text = this._seed; this._seed = '';
    if (text && this.input) { this.input.value = text; this.send(); }
  }

  build() {
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { display:block; }
        :host * { user-select:text; -webkit-user-select:text; box-sizing:border-box; }
        button { user-select:none; -webkit-user-select:none; cursor:pointer; font:inherit; }
        ha-card { display:flex; flex-direction:column; height:${this.config?.height || '70vh'}; overflow:hidden; }
        .top { display:flex; align-items:center; gap:8px; padding:12px 16px 4px; }
        .title { font-weight:600; flex:1; }
        .new { background:none; border:1px solid var(--divider-color); color:var(--primary-text-color); border-radius:16px; padding:4px 12px; }
        .log { flex:1; overflow-y:auto; padding:8px 16px; display:flex; flex-direction:column; gap:8px; }
        .msg { max-width:88%; padding:8px 12px; border-radius:14px; line-height:1.4; white-space:pre-wrap; word-wrap:break-word; }
        .user { align-self:flex-end; background:var(--primary-color); color:var(--text-primary-color, #fff); }
        .assistant { align-self:flex-start; background:var(--secondary-background-color); color:var(--primary-text-color); }
        .tool { align-self:flex-start; font-size:12px; color:var(--secondary-text-color); padding:0 4px; }
        .tool.error, .tool.blocked { color:var(--error-color); }
        ha-card { position:relative; }
        .msg a { color:inherit; text-decoration:underline; word-break:break-all; cursor:pointer; }
        .sheet { position:absolute; inset:0; z-index:5; display:flex; flex-direction:column; background:var(--card-background-color); }
        .sheet[hidden] { display:none; }
        .sheet .bar { display:flex; align-items:center; gap:8px; padding:8px 12px; border-bottom:1px solid var(--divider-color); }
        .sheet .host { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--secondary-text-color); font-size:13px; }
        .sheet .ext { color:var(--primary-color); font-size:13px; }
        .sheet .x { border:none; border-radius:16px; padding:4px 14px; background:var(--primary-color); color:var(--text-primary-color, #fff); }
        .sheet iframe { flex:1; border:0; width:100%; background:#fff; }
        .cams { align-self:stretch; display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:8px; }
        .cam { position:relative; border-radius:10px; overflow:hidden; background:var(--secondary-background-color); cursor:pointer; aspect-ratio:16/9; }
        .cam img { width:100%; height:100%; object-fit:cover; display:block; }
        .cam span { position:absolute; left:6px; bottom:6px; font-size:12px; padding:2px 8px; border-radius:10px; background:rgba(0,0,0,.6); color:#fff; }
        .steps { align-self:flex-start; font-size:12px; color:var(--secondary-text-color); }
        .steps summary { cursor:pointer; user-select:none; -webkit-user-select:none; padding:0 4px; list-style:none; }
        .steps summary::-webkit-details-marker { display:none; }
        .steps summary::after { content:' ▸'; }
        .steps[open] summary::after { content:' ▾'; }
        .steps summary.busy, .tool.dots { font-size:14px; color:var(--primary-text-color); }
        .steps summary.busy::before { content:''; display:inline-block; width:9px; height:9px; margin-right:7px;
          border:2px solid var(--divider-color); border-top-color:var(--primary-color); border-radius:50%; animation:ai-spin 1s linear infinite; }
        @keyframes ai-spin { to { transform:rotate(360deg); } }
        @media (prefers-reduced-motion:reduce) { .steps summary.busy::before, .tool.dots::after { animation:none; } }
        .steps[open] summary { margin-bottom:2px; }
        .steps .list { padding-left:12px; display:flex; flex-direction:column; gap:2px; }
        .err { align-self:flex-start; color:var(--error-color); font-size:14px; }
        .approval { align-self:flex-start; border:1px solid var(--divider-color); border-radius:12px; padding:8px 12px; display:flex; flex-direction:column; gap:6px; }
        .approval .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
        .approval button { border:none; border-radius:14px; padding:4px 12px; }
        .yes { background:var(--primary-color); color:var(--text-primary-color, #fff); }
        .no { background:var(--secondary-background-color); color:var(--primary-text-color); }
        .fb { align-self:flex-start; display:flex; align-items:center; gap:6px; flex-wrap:wrap; min-height:22px; margin-top:-4px; padding:0 4px; font-size:12px; color:var(--secondary-text-color); }
        .fb .down { background:none; border:none; padding:0 4px; font-size:13px; line-height:1; opacity:.4; filter:grayscale(1); }
        .fb .down:hover, .fb .down:focus-visible { opacity:.85; }
        .fb input { width:min(260px, 60vw); padding:3px 10px; border-radius:14px; border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); font:inherit; }
        .fb .act { border:none; border-radius:14px; padding:3px 10px; }
        .dots::after { content:'…'; animation:blink 1s infinite; }
        @keyframes blink { 50% { opacity:.3; } }
        form { display:flex; gap:8px; padding:8px 12px 12px; border-top:1px solid var(--divider-color); }
        .attach { border:none; background:none; color:var(--secondary-text-color); min-width:40px; display:flex; align-items:center; justify-content:center; --mdc-icon-size:22px; }
        .attach:hover, .attach:focus-visible { color:var(--primary-text-color); }
        .files { display:flex; flex-wrap:wrap; gap:6px; padding:8px 12px 0; border-top:1px solid var(--divider-color); }
        .files:empty { display:none; }
        .files:not(:empty) + form { border-top:none; }
        .chip { display:inline-flex; align-items:center; gap:6px; max-width:100%; padding:4px 6px 4px 10px; border-radius:14px; background:var(--secondary-background-color); font-size:13px; color:var(--primary-text-color); }
        .chip span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:200px; }
        .chip.busy span::after { content:' · uploading…'; color:var(--secondary-text-color); }
        .chip.bad { color:var(--error-color); }
        .chip button { border:none; background:none; color:var(--secondary-text-color); padding:0 4px; font-size:14px; line-height:1; }
        .file { align-self:flex-end; font-size:13px; color:var(--secondary-text-color); display:flex; align-items:center; gap:8px; }
        .file img { max-width:160px; max-height:110px; border-radius:10px; display:block; }
        .drop { position:absolute; inset:0; z-index:4; display:flex; align-items:center; justify-content:center; background:rgba(0,191,255,.12); border:2px dashed #00bfff; border-radius:inherit; font-weight:600; color:var(--primary-text-color); pointer-events:none; }
        .drop[hidden] { display:none; }
        .changed { align-self:flex-start; display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:13px; padding:6px 10px; border-radius:12px; border:1px solid rgba(0,191,255,.45); background:rgba(0,191,255,.08); color:var(--primary-text-color); }
        .changed button, .prefs .act2 { border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); border-radius:14px; padding:2px 10px; font-size:12px; }
        textarea { flex:1; resize:none; min-height:44px; max-height:120px; padding:12px 14px; border-radius:12px; border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); font:inherit; line-height:1.35; overflow-y:auto; scrollbar-width:none; }
        textarea::-webkit-scrollbar { display:none; }
        textarea:focus { outline:none; }
        textarea:focus-visible { outline:2px solid var(--primary-color); outline-offset:0; border-color:transparent; }
        .attach { border-radius:12px; }
        .attach:focus-visible, .send:focus-visible { outline:2px solid var(--primary-color); outline-offset:2px; }
        .send { border:none; border-radius:12px; padding:0 16px; background:var(--primary-color); color:var(--text-primary-color, #fff); }
        .skel { align-self:stretch; display:flex; flex-direction:column; gap:10px; padding:8px 0; }
        .skel i { display:block; height:12px; border-radius:6px; background:var(--ai-s3, var(--secondary-background-color)); animation:breathe 1.6s ease-in-out infinite alternate; }
        .skel i:nth-child(1) { width:90%; } .skel i:nth-child(2) { width:70%; } .skel i:nth-child(3) { width:40%; }
        @keyframes breathe { from { opacity:1; } to { opacity:.45; } }
        @media (prefers-reduced-motion: reduce) { .skel i { animation:none; } }
        .offline { align-self:flex-start; display:flex; flex-direction:column; align-items:flex-start; gap:6px; font-size:14px; color:var(--primary-text-color); }
        .offline span::before { content:''; display:inline-block; width:6px; height:6px; margin:0 8px 2px 0; border-radius:50%; vertical-align:middle; background:var(--ai-warn, var(--warning-color, #ffc533)); }
        form .send, form .attach { align-self:flex-end; height:44px; }
        .offline button, .see button, .unsent button { border:none; border-radius:14px; padding:4px 12px; }
        .unsent { align-self:flex-end; font-size:14px; }
        .see { align-self:flex-start; border:1px solid var(--divider-color); border-radius:12px; padding:8px 12px; display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:14px; }
        .prefs .toggle { cursor:pointer; }
        .prefs .toggle input { width:20px; height:20px; accent-color:var(--primary-color); flex:none; }
        .empty { color:var(--secondary-text-color); margin:auto; text-align:center; }
        .practice[aria-pressed="true"] { background:var(--warning-color, #ff9800); border-color:transparent; color:#000; }
        .banner { margin:4px 16px 0; padding:6px 10px; border-radius:10px; font-size:13px; background:rgba(255,152,0,.15); color:var(--primary-text-color); }
        .banner[hidden] { display:none; }
        .gear { background:none; border:none; padding:4px; border-radius:50%; color:var(--secondary-text-color); display:flex; --mdc-icon-size:20px; }
        .gear:hover, .gear:focus-visible { color:var(--primary-text-color); }
        .top.tight { gap:4px; padding:10px 8px 4px 16px; }
        .top.tight .new { padding:4px 10px; font-size:13px; }
        .top.tight .gear { min-width:36px; min-height:36px; justify-content:center; align-items:center; }
        .prefs { position:absolute; inset:0; z-index:6; display:flex; flex-direction:column; background:var(--card-background-color); }
        .prefs[hidden] { display:none; }
        .prefs .bar { display:flex; align-items:center; padding:12px 16px 8px; border-bottom:1px solid var(--divider-color); }
        .prefs .bar b { flex:1; }
        .prefs .done { border:none; border-radius:16px; padding:4px 14px; background:var(--primary-color); color:var(--text-primary-color, #fff); }
        .prefs .body { flex:1; overflow-y:auto; padding:4px 16px 16px; }
        .prefs h3 { font-size:13px; font-weight:600; margin:16px 0 4px; color:var(--secondary-text-color); }
        .prefs .hint { font-size:13px; color:var(--secondary-text-color); margin:2px 0; }
        .prefs .item { display:flex; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid var(--divider-color); }
        .prefs .item .what { flex:1; min-width:0; overflow-wrap:anywhere; }
        .prefs .item .when { font-size:12px; color:var(--secondary-text-color); white-space:nowrap; }
        .prefs .open { flex:1; min-width:0; text-align:left; background:none; border:none; padding:0; color:var(--primary-text-color); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .prefs .rm { background:none; border:1px solid var(--divider-color); border-radius:14px; padding:2px 10px; font-size:12px; color:var(--secondary-text-color); }
        .prefs .erase { margin-top:8px; border:1px solid var(--error-color); color:var(--error-color); background:none; border-radius:16px; padding:6px 14px; }
        .prefs .confirm { display:flex; flex-direction:column; gap:8px; margin-top:8px; }
        .prefs .confirm .row { display:flex; gap:8px; }
        .prefs .confirm .go { border:none; border-radius:16px; padding:6px 14px; background:var(--error-color); color:#fff; }
        .prefs .confirm .cancel { border:none; border-radius:16px; padding:6px 14px; background:var(--secondary-background-color); color:var(--primary-text-color); }
      </style>
      <ha-card>
        <div class="top"><div class="title">${this.config?.title || 'ROAMiQ AI'}</div><button class="new practice" type="button" aria-pressed="false" title="Practice mode: try anything; nothing on the rig changes">Practice</button><button class="new" type="button">New chat</button><button class="gear" type="button" aria-label="Settings" title="Settings"><ha-icon icon="mdi:cog"></ha-icon></button>${this.floating ? '<button class="gear min" type="button" aria-label="Minimize chat" title="Minimize"><ha-icon icon="mdi:chevron-down"></ha-icon></button><button class="gear close" type="button" aria-label="Close chat" title="Close"><ha-icon icon="mdi:close"></ha-icon></button>' : this.embedded ? '<button class="new close" type="button" aria-label="Close">Close</button>' : ''}</div>
        <div class="banner" hidden>Practice mode: ROAMiQ AI shows what it would do, but nothing on the rig changes.</div>
        <div class="log"><div class="empty">Ask your rig anything.</div></div>
        <div class="sheet" hidden><div class="bar"><span class="host"></span><a class="ext" target="_blank" rel="noopener noreferrer">Open in new tab</a><button class="x" type="button">Close</button></div><iframe sandbox="allow-scripts allow-same-origin allow-popups allow-forms" referrerpolicy="no-referrer"></iframe></div>
        <div class="prefs" hidden role="dialog" aria-label="ROAMiQ AI settings"><div class="bar"><b>Settings</b><button class="done" type="button">Done</button></div><div class="body"></div></div>
        <div class="drop" hidden>Drop a photo or PDF</div>
        <div class="files"></div>
        <form><button class="attach" type="button" aria-label="Attach a photo or PDF" title="Attach a photo or PDF"><ha-icon icon="mdi:paperclip"></ha-icon></button><input class="picker" type="file" accept="image/jpeg,image/png,image/gif,image/webp,application/pdf" multiple hidden><textarea rows="1" placeholder="Ask or tell ROAMiQ AI…"></textarea><button class="send" type="submit">Send</button></form>
      </ha-card>`;
    this.log = root.querySelector('.log');


    this._pinned = true;
    this.log.addEventListener('scroll', () => {
      if (this.log.clientHeight) this._pinned = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 40;
    }, { passive: true });
    const follow = () => { if (this._pinned) this.log.scrollTop = this.log.scrollHeight; };
    if (window.ResizeObserver) new ResizeObserver(follow).observe(this.log);
    this.log.addEventListener('load', follow, true);
    this.input = root.querySelector('textarea');
    this.sheet = root.querySelector('.sheet');
    this.sheet.querySelector('.x').addEventListener('click', () => this.closePage());
    root.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); this.send(); });

    this.files = [];
    this.fileBox = root.querySelector('.files');
    const picker = root.querySelector('.picker');
    root.querySelector('.attach').addEventListener('click', () => picker.click());
    picker.addEventListener('change', () => { [...picker.files].forEach((f) => this.attach(f)); picker.value = ''; });
    const card = root.querySelector('ha-card'), drop = root.querySelector('.drop');
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    card.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth += 1; drop.hidden = false; });
    card.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    card.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    card.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; drop.hidden = true;
      [...e.dataTransfer.files].forEach((f) => this.attach(f));
    });
    this.input.addEventListener('paste', (e) => {
      const pics = [...(e.clipboardData?.files || [])];
      if (pics.length) { e.preventDefault(); pics.forEach((f) => this.attach(f)); }
    });

    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(); }
      else if (e.key === 'Escape' && this.floating) this.dispatchEvent(new CustomEvent('minimize-chat', { bubbles: true, composed: true }));
    });

    this.input.addEventListener('input', () => this.fit());
    root.querySelector('.close')?.addEventListener('click', () => this.dispatchEvent(new CustomEvent('close-chat', { bubbles: true, composed: true })));
    root.querySelector('.min')?.addEventListener('click', () => this.dispatchEvent(new CustomEvent('minimize-chat', { bubbles: true, composed: true })));
    if (this.floating) root.querySelector('.top').classList.add('tight');
    root.querySelector('.new:not(.practice)').addEventListener('click', () => this.newChat());
    this.prefs = root.querySelector('.prefs');
    root.querySelector('.gear').addEventListener('click', () => this.openSettings());
    this.prefs.querySelector('.done').addEventListener('click', () => { this.prefs.hidden = true; });
    root.querySelector('.practice').addEventListener('click', () => { this.practice = !this.practice; });
    this.practice = load(PRACTICE) === '1';
  }



  get practice() { return this._practice || false; }
  set practice(value) {
    this._practice = value || false;
    save(PRACTICE, value ? '1' : null);
    const button = this.shadowRoot?.querySelector('.practice');
    if (button) { button.setAttribute('aria-pressed', String(!!value)); this.shadowRoot.querySelector('.banner').hidden = !value; }
  }


  async base() {
    if (this._base) return this._base;
    this._addon = await findHubAddon(this._hass);
    await this.session();
    this._base = this._addon.ingress_url.replace(/\/$/, '');
    return this._base;
  }
  async session() {
    if (!this._addon) this._addon = await findHubAddon(this._hass);
    const sid = await openIngressSession(this._hass, this._addon);
    document.cookie = `ingress_session=${sid};path=/api/hassio_ingress/;SameSite=Strict${location.protocol === 'https:' ? ';Secure' : ''}`;
    this._sessionAt = Date.now();
  }
  async fetch(path, init = {}, retried = false) {
    const base = await this.base();
    if (Date.now() - (this._sessionAt || 0) > 10 * 60 * 1000) await this.session();
    const response = await net(fetch(base + path, { credentials: 'same-origin', cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', 'X-RoamIQ-Agent': '1', Accept: STREAM, ...(init.headers || {}) } }));
    if (!response.ok) {
      const raw = await response.text().catch(() => '');

      let refusal = null;
      try { refusal = JSON.parse(raw); } catch {   }
      if (response.status === 403 && refusal?.error === 'admin_required') {
        throw Object.assign(new Error(refusal.message || 'Only an administrator account can do that.'), { adminOnly: true, hub: true, status: 403 });
      }
      const denied = response.status === 401 || response.status === 403;
      if (denied && !retried) {


        this._base = null; this._sessionAt = 0;
        return this.fetch(path, init, true);
      }
      let message = 'ROAMiQ AI couldn\'t answer. Try again?';
      try { message = JSON.parse(raw).message || message; } catch {

        if (!denied && response.status < 500 && raw && raw.length < 160 && !/<|\d{3}:/.test(raw)) message = raw;
      }
      if (denied) { this._base = null; message = OFFLINE; }


      const hubJson = !!refusal && typeof refusal === 'object' && (typeof refusal.message === 'string' || typeof refusal.error === 'string');
      const fromHub = !denied && (![502, 503, 504].includes(response.status) || hubJson);
      throw Object.assign(new Error(message), { offline: denied, hub: fromHub, dropped: !denied && !fromHub, status: response.status });
    }
    return response;
  }

  fit() { const box = this.input; box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight + 2, 120)}px`; }



  skeleton() {
    this.log.setAttribute('aria-busy', 'true');
    const box = document.createElement('div'); box.className = 'skel'; box.setAttribute('aria-label', 'Loading');
    box.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    this.log.replaceChildren(box);
  }

  offline(retry) {
    this.log.removeAttribute('aria-busy'); this.log.querySelector('.skel')?.remove();
    this.log.querySelectorAll('.offline').forEach((el) => el.remove());
    const row = this.add('offline', '');
    row.setAttribute('role', 'status');
    const again = Object.assign(document.createElement('button'), { type: 'button', className: 'no', textContent: 'Try again' });
    again.addEventListener('click', () => { row.remove(); retry(); });
    row.append(Object.assign(document.createElement('span'), { textContent: OFFLINE }), again);
  }


  notSent(sent) {
    this._unsent ||= [];
    if (!this._unsent.includes(sent)) this._unsent.push(sent);
    this.drawUnsent(sent);
  }
  drawUnsent(sent) {
    sent.row?.remove();
    const users = this.log.querySelectorAll('.msg.user');
    if (sent.text && users[users.length - 1]?.textContent !== sent.text) this.add('msg user', sent.text);
    const row = this.add('unsent', '');
    row.setAttribute('role', 'status');
    const again = Object.assign(document.createElement('button'), { type: 'button', className: 'no', textContent: NOT_SENT });
    again.addEventListener('click', () => this.resend(sent));
    row.append(again);
    sent.row = row;
  }
  resend(sent) {
    this._unsent = (this._unsent || []).filter((s) => s !== sent);
    sent.row?.remove(); sent.row = null;
    this._drawn = null;
    this.stream(sent.start, sent);
  }


  async checkSent(sent) {
    if (document.visibilityState === 'hidden') { this._checkSent = sent; return; }
    this._checkSent = null;
    let data = null;
    try { data = await net((await this.fetch(`/api/agent/conversations?id=${encodeURIComponent(sent.cid)}`)).json()); } catch { data = null; }
    if (data && arrived(data, sent)) {
      if (this.cid === sent.cid) { this._recovering = true; this.reconnect(); }
      return;
    }
    if (this.cid === sent.cid) this.notSent(sent);
    if (!this.live) this.emit({ phase: 'idle' });
  }

  retrying(on) {
    this.log.querySelectorAll('.retrying').forEach((el) => el.remove());
    if (!on) return;
    const row = this.add('offline retrying', '');
    row.setAttribute('role', 'status');
    row.append(Object.assign(document.createElement('span'), { textContent: RETRYING }));
  }
  add(cls, text, force = false) {
    this.log.querySelector('.empty')?.remove();
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text || '';
    this.log.appendChild(el);
    if (force) this.log.scrollTop = this.log.scrollHeight; else this.scroll();
    return el;
  }



  linkify(el) {
    const lines = el.textContent.split('\n').map((line) => {
      const head = /^\s{0,3}#{1,6}\s+/.test(line);
      line = line.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^(\s*)[-*]\s+/, '$1• ');
      return { line, head };
    });
    const re = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?*])/g;
    const out = [];
    lines.forEach(({ line, head }, i) => {
      if (i) out.push(document.createTextNode('\n'));
      const parts = []; let last = 0, m;
      while ((m = re.exec(line))) {
        parts.push(document.createTextNode(line.slice(last, m.index)));
        if (m[1] !== undefined) { const b = document.createElement('b'); b.textContent = m[1]; parts.push(b); }
        else parts.push(this.link(m[3] || m[4], m[2] || m[4]));
        last = m.index + m[0].length;
      }
      parts.push(document.createTextNode(line.slice(last)));
      if (head) { const b = document.createElement('b'); b.append(...parts); out.push(b); } else out.push(...parts);
    });
    el.replaceChildren(...out);
  }

  link(url, label) {
    const a = document.createElement('a'); a.textContent = label; a.href = url;
    a.addEventListener('click', (e) => { e.preventDefault(); this.openPage(url); });
    return a;
  }


  openPage(url) {
    let u; try { u = new URL(url); } catch { return; }
    if (!/^https?:$/.test(u.protocol)) return;

    if (/(^|\.)roamiq\.com$/.test(u.hostname) && u.pathname.endsWith('.md')) u.pathname = u.pathname.slice(0, -3);
    let tab = null;
    try { tab = window.open(u.href, '_blank'); } catch {   }
    if (tab) { try { tab.opener = null; } catch {   } return; }
    this.sheet.querySelector('.host').textContent = u.hostname + u.pathname;
    this.sheet.querySelector('.ext').href = u.href;
    this.sheet.querySelector('iframe').src = u.href;
    this.sheet.hidden = false;
  }
  closePage() { this.sheet.hidden = true; this.sheet.querySelector('iframe').src = 'about:blank'; }



  emit(detail) { this.dispatchEvent(new CustomEvent('agent-state', { detail })); }


  decide(decisions, note = 'Decided') {
    this.dropRows(Object.keys(decisions));
    this.add('tool', note);
    this.send(decisions);
  }


  waitingItems() {
    return [...this.log.querySelectorAll('.approval .row')].map((row) => ({ id: row.dataset.id, label: row.dataset.label }));
  }


  dropRows(ids) {
    const gone = new Set(ids);
    for (const row of [...this.log.querySelectorAll('.approval .row')]) if (gone.has(row.dataset.id)) row.remove();
    for (const box of [...this.log.querySelectorAll('.approval')]) if (!box.querySelector('.row')) box.finish ? box.finish() : box.remove();
  }


  navigate() {
    const path = this.go; this.go = null;
    if (!path || !path.startsWith('/') || path.startsWith('//')) return;
    this.emit({ phase: 'navigated', path });
    history.pushState(null, '', path);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }


  cameras(ids) {
    this.log.querySelector('.empty')?.remove();
    const grid = document.createElement('div'); grid.className = 'cams';

    const seen = new Set();
    const watch = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => { for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); }) : null;
    for (const id of ids || []) {
      const st = this._hass?.states?.[id]; if (!st) continue;
      const tile = document.createElement('div'); tile.className = 'cam';
      const img = document.createElement('img'); img.alt = st.attributes.friendly_name || id; img.loading = 'lazy';
      const label = document.createElement('span'); label.textContent = st.attributes.friendly_name || id;
      tile.append(img, label);
      tile.addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true })));
      grid.appendChild(tile);
      const refresh = () => { const pic = this._hass?.states?.[id]?.attributes?.entity_picture; if (pic) img.src = pic + (pic.includes('?') ? '&' : '?') + 't=' + Date.now(); };
      refresh();
      watch?.observe(tile);
      const timer = setInterval(() => {
        if (!grid.isConnected) { watch?.disconnect(); return clearInterval(timer); }
        if (document.visibilityState === 'visible' && (!watch || seen.has(tile))) refresh();
      }, 4000);
    }
    if (grid.children.length) { this.log.appendChild(grid); this.scroll(); }
  }



  progressLabel(raw) {
    const text = String(raw || '').trim().replace(/\s+/g, ' ').replace(/(?:…|\.{3})$/, '');
    const technical = /[_/\\{}\[\]<>]|\w\.\w|\b(?:API|JSON|YAML|WebSocket|Lovelace|entity|entities|registry|service call|HA|HACS|integration)\b/i;
    if (/^(?:Reading|Checking|Looking up) (?:a |your )?dashboard$/i.test(text)) return 'Checking your dashboard';
    if (/^Listing your dashboards$/i.test(text)) return 'Finding your dashboards';
    if (/^(?:Saving|Changing) a dashboard$/i.test(text)) return 'Updating your dashboard';
    const friendly = id => {
      const name = id && this._hass?.states?.[id]?.attributes?.friendly_name;
      return name && !technical.test(name) ? name : '';
    };
    if (/registry|entities|find devices/i.test(text)) return 'Looking through your devices';
    if (/dashboard|lovelace/i.test(text) && technical.test(text)) return 'Working on your dashboard';
    if (/^(?:Reading|Checking|Looking up)\b/i.test(text)) {
      if (/^(?:Reading|Checking|Looking up) (?:sensor\.)?(?:your )?fresh[ _-]?water(?:[ _-]tank)?(?:[ _-](?:level|percent|percentage))?$/i.test(text))
        return 'Checking your fresh water level';
      const id = text.match(/^(?:Reading|Checking|Looking up) ([\w]+\.[\w]+)$/i)?.[1];
      const name = friendly(id);
      if (name) return 'Checking ' + name;
      if (technical.test(text)) return 'Checking your devices';
    }
    if (/^(?:call service|[\w]+\.\w+\s*→)|\b(?:turn_on|turn_off)\b/i.test(text)) {
      const id = text.match(/→ (\w+\.\w+)$/)?.[1];
      const name = friendly(id);
      const action = text.match(/^\w+\.turn_(on|off)\b/)?.[1];
      return name && action ? 'Turning ' + action + ' ' + name : 'Sending your request';
    }
    if (/^(?:get states|Looking up devices)$/i.test(text)) return 'Checking your devices';
    if (/^look at screen$/i.test(text)) return 'Checking your screen';
    if (/^roamiq docs$/i.test(text)) return 'Looking through the ROAMiQ guides';
    if (/^show cameras$/i.test(text)) return 'Finding your cameras';
    if (/^list phones$/i.test(text)) return 'Finding your phones';
    if (/^open page$/i.test(text)) return 'Opening the page';
    if (/^GET /i.test(text)) return 'Checking your system';
    if (!text || technical.test(text) || /^(?:web fetch|web search|suggest|remember|forget|search history)$/i.test(text))
      return 'Working on your request';
    return text;
  }



  step(row, status, label, note) {
    label = this.progressLabel(label);
    let group = this.log.lastElementChild;
    if (!row && !group?.classList.contains('steps')) {
      this.log.querySelector('.empty')?.remove();
      group = document.createElement('details');
      group.className = 'steps';
      group.append(document.createElement('summary'), Object.assign(document.createElement('div'), { className: 'list' }));
      group.querySelector('summary').setAttribute('aria-live', 'polite');
      this.log.appendChild(group);
    }
    if (row && !row.isConnected) return row;
    group = row ? row.closest('details') : group;
    row = row || group.querySelector('.list').appendChild(document.createElement('div'));
    row.className = `tool ${status}`;
    row.dataset.label = label;
    row.dataset.note = note || '';
    const prev = row.previousElementSibling;
    if (status !== 'running' && prev && prev.dataset.label === label && prev.classList.contains(status) && prev.dataset.note === row.dataset.note) {
      prev.dataset.count = String(Number(prev.dataset.count || 1) + 1);
      row.remove();
      row = prev;
    }
    const count = Number(row.dataset.count || 1);
    const reason = status === 'blocked' ? 'Not allowed' : status === 'error' ? 'Couldn’t finish'
      : status === 'unknown' ? 'Not confirmed' : '';
    row.textContent = label + (count > 1 ? ` ×${count}` : '') + (reason ? ` — ${reason}` : '')
      + (note === 'stopped retrying' ? ' (stopped retrying)' : note === 'too big to send in one go' ? ' (too much at once)' : '');
    this.stepSummary(group);
    this.scroll();
    return row;
  }

  stepSummary(group) {
    const active = [...group.querySelectorAll('div.running')].at(-1);
    const summary = group.querySelector('summary');
    summary.className = active ? 'busy' : '';
    summary.textContent = active ? active.dataset.label + '…'
      : group.querySelector('div.unknown') ? 'I couldn’t confirm every step'
      : group.querySelector('div.error, div.blocked') ? 'Some steps didn’t go through'
      : 'View details';
  }

  settle() {

    for (const row of this.log.querySelectorAll('.steps .list > div.running')) {
      this.step(row, 'unknown', row.dataset.label, row.dataset.note);
    }
  }



  connectedCallback() {
    if (!this._onWake) {
      this._onWake = (e) => this.wake(e);
      document.addEventListener('visibilitychange', this._onWake);
      addEventListener('pageshow', this._onWake);
      addEventListener('location-changed', this._onWake);
    }
    if (this._built && !this.live) this.resync();
  }
  disconnectedCallback() {
    if (this._onWake) {
      document.removeEventListener('visibilitychange', this._onWake);
      removeEventListener('pageshow', this._onWake);
      removeEventListener('location-changed', this._onWake);
      this._onWake = null;
    }
  }
  wake(e) {
    if (document.visibilityState === 'hidden') { this._hiddenAt ||= Date.now(); return; }

    if (e?.type === 'location-changed' && !this.live && !this._recovering) return;
    const away = this._hiddenAt ? Date.now() - this._hiddenAt : 0;
    this._hiddenAt = 0;
    if (this._checkSent) { this.checkSent(this._checkSent); return; }
    if (this.live) {


      if (away > 3000 || Date.now() - (this._heard || Date.now()) > 40000) this.drop();
      return;
    }
    if (this._recovering) this.reconnect();
    else if (Date.now() - (this._syncedAt || 0) > 15000) this.resync();
  }

  drop() { for (const c of this._streams || []) c.abort(); }




  async reconnect(attempt = 0) {
    clearTimeout(this._retry); this._retry = null;
    if (!this._recovering || !this.cid) { this._recovering = false; return; }
    if (document.visibilityState === 'hidden') return;
    const result = await this.resync();
    if (result === 'busy') return;
    if (result === 'ok' || this.live) { this.retrying(false); return; }
    if (attempt + 1 >= RETRIES) {
      this.retrying(false);
      this.offline(() => { this._recovering = true; this.reconnect(); });
      if (!this.live) this.emit({ phase: 'idle' });
      return;
    }
    this.retrying(true);
    this._retry = setTimeout(() => this.reconnect(attempt + 1), Math.min(30000, 2000 * 2 ** attempt));
  }

  async resync() {
    if (!this.cid) return 'ok';
    if (this._resyncing) return 'busy';
    this._resyncing = true;
    try {
      const data = await net((await this.fetch(`/api/agent/conversations?id=${encodeURIComponent(this.cid)}`)).json());
      if (this.live) return 'ok';
      const recovered = this._recovering; this._recovering = false;

      if (!data.running_turn && JSON.stringify(data) === this._drawn) { this._syncedAt = Date.now(); this.log.querySelectorAll('.offline').forEach((el) => el.remove()); }
      else this.render(data);
      if (recovered && !data.running_turn && !data.approval?.length) {

        const last = data.messages?.[data.messages.length - 1];
        const answered = last?.role === 'assistant';
        this.emit({ phase: 'done', answered, preview: answered ? last.text || '' : '' });
      }
      return 'ok';
    } catch (e) {

      const again = dropped(e) || !!e?.offline;
      if (!again && this._recovering) { this._recovering = false; if (!this.live) this.emit({ phase: 'idle' }); }
      return again ? 'failed' : 'ok';
    } finally { this._resyncing = false; }
  }
  render(data) {
    this._drawn = JSON.stringify(data);
    this.log.removeAttribute('aria-busy');
    this.log.replaceChildren();
    for (const m of data.messages || []) {
      if (m.role === 'tool') this.step(null, m.status || 'done', m.text);
      else if (m.role === 'cameras') this.cameras(m.entity_ids);
      else if (m.role === 'file') this.fileRow(m.name, m.kind, m.kind === 'photo' ? m.url : null);
      else { const el = this.add(`msg ${m.role}`, m.text); if (m.role === 'assistant') this.linkify(el); }
    }
    if (!data.messages?.length) this.log.innerHTML = '<div class="empty">Ask your rig anything.</div>';
    if (data.approval?.length) { this.approval(data.approval); this.emit({ phase: 'approval', items: data.approval }); }
    else if (!data.running_turn && data.messages?.[data.messages.length - 1]?.role === 'assistant') this.feedback();

    this._unsent = (this._unsent || []).filter((s) => s.cid !== data.id || !arrived(data, s));
    for (const s of this._unsent) if (s.cid === data.id) this.drawUnsent(s);
    this._pinned = true;
    this.log.scrollTop = this.log.scrollHeight;
    this._syncedAt = Date.now();
    if (data.running_turn) this.watch(data.running_turn);
  }
  scroll() { if (this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 160) this.log.scrollTop = this.log.scrollHeight; }

  async restore(again = false) {
    this.cid = load(KEY);
    if (!this.cid) return;
    if (!again) this.skeleton();
    try {
      this.render(await net((await this.fetch(`/api/agent/conversations?id=${encodeURIComponent(this.cid)}`)).json()));
    } catch (e) {
      if (e?.hub && /not found/i.test(e?.message || '')) { this.cid = null; save(KEY, null); this.newChat(); }

      else if (dropped(e) && !again) setTimeout(() => this.restore(true), 2000);
      else this.offline(() => this.restore());
    }
  }


  attach(file) {
    if (!agentAdmin) return;
    const ok =/^(image\/(jpeg|png|gif|webp)|application\/pdf)$/.test(file.type);
    const item = { name: file.name || 'photo.jpg', ready: null, info: null };
    const chip = document.createElement('span'); chip.className = 'chip busy';
    const label = Object.assign(document.createElement('span'), { textContent: item.name });
    const rm = Object.assign(document.createElement('button'), { type: 'button', textContent: '✕' });
    rm.setAttribute('aria-label', `Remove ${item.name}`);
    rm.addEventListener('click', () => { this.files = this.files.filter((f) => f !== item); chip.remove(); });
    chip.append(label, rm); this.fileBox.appendChild(chip);
    const fail = (message) => { chip.className = 'chip bad'; label.textContent = `${item.name}: ${message}`; this.files = this.files.filter((f) => f !== item); };
    if (!ok) { fail('only photos and PDFs'); return; }
    if (file.size > 10 * 1024 * 1024) { fail('over 10 MB'); return; }
    this.files.push(item);
    item.ready = (async () => {
      const r = await this.fetch(`/api/agent/upload?name=${encodeURIComponent(item.name)}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type, Accept: 'application/json' } });
      item.info = await r.json();
      if (file.type.startsWith('image/')) {
        const small = await shrink(file).catch(() => null);
        if (small) await this.fetch(`/api/agent/upload?preview=${encodeURIComponent(item.info.file)}`, { method: 'POST', body: small, headers: { 'Content-Type': 'image/jpeg', Accept: 'application/json' } }).catch(() => null);
        item.thumb = URL.createObjectURL(small || file);
      }
      chip.className = 'chip';
    })().catch((e) => fail(said(e, "couldn't upload")));
  }

  async send(approvals) {
    const text = this.input.value.trim();
    const files = approvals ? [] : this.files;
    if (!text && !approvals && !files.length) return;
    if (files.length) {

      await Promise.all(files.map((f) => f.ready));
      this.files = []; this.fileBox.replaceChildren();
    }
    const attachments = files.filter((f) => f.info).map((f) => ({ file: f.info.file, name: f.name }));
    if (!text && !approvals && !attachments.length) return;
    if (text || attachments.length) { this.input.value = ''; this.fit(); }
    for (const f of files.filter((x) => x.info)) this.fileRow(f.name, f.info.kind, f.thumb || null);
    if (text) this.add('msg user', text, true);
    this._drawn = null;
    if (!this.cid) { this.cid = uuid(); save(KEY, this.cid); }

    this.log.querySelectorAll('.fb, .offline').forEach((el) => el.remove());

    let screen = null;
    if (text || attachments.length) { try { screen = screenInfo(this._hass); } catch {   } }

    const clientId = approvals ? null : uuid();
    const body = JSON.stringify({ conversation_id: this.cid, ...(clientId ? { client_id: clientId } : {}), ...(this.roles ? { rig_roles: this.roles } : {}), practice: this.practice ? { on: true, live: this.practice.live || [] } : { on: false }, ...(text ? { text } : {}), ...(attachments.length ? { attachments } : {}), ...(approvals ? { approvals } : {}), ...(screen ? { screen } : {}) });

    const start = (signal) => this.fetch('/api/agent/turn', { method: 'POST', body, signal });

    this.stream(start, approvals ? null : { cid: this.cid, text, start, clientId });
  }
  watch(turnId) { this.stream((signal) => this.fetch(`/api/agent/turn?turn_id=${encodeURIComponent(turnId)}`, { signal })); }



  async look(item) {
    const answer = (extra) => this.fetch('/api/agent/look', { method: 'POST', headers: { Accept: 'application/json' }, body: JSON.stringify({ id: item.id, ...extra }) }).catch(() => null);

    if (item.ask && !(await this.askToSee())) return answer({ declined: true });
    try { await answer({ read: await readScreen(this._hass), ...(item.ask ? { allowed_once: true } : {}) }); } catch (e) { answer({ error: e?.message || 'unreadable' }); }
  }
  askToSee() {
    return new Promise((resolve) => {
      const box = this.add('see', '');
      box.append(Object.assign(document.createElement('span'), { textContent: SEE_ASK }));
      const yes = Object.assign(document.createElement('button'), { type: 'button', className: 'yes', textContent: 'Allow' });
      const no = Object.assign(document.createElement('button'), { type: 'button', className: 'no', textContent: 'Not now' });
      const done = (value) => { clearTimeout(timer); box.remove(); this.add('tool', value ? '✓ Allowed this once' : 'Not now'); resolve(value); };

      const timer = setTimeout(() => { box.remove(); resolve(false); }, 44000);
      yes.addEventListener('click', (e) => { e.stopPropagation(); done(true); });
      no.addEventListener('click', (e) => { e.stopPropagation(); done(false); });
      box.append(yes, no);
      this.emit({ phase: 'running', step: 'Waiting for your OK to see the screen' });
    });
  }



  async stream(start, sent = null) {

    let started = !sent;
    let unsure = false;
    let duplicate = false;
    const ctrl = new AbortController();
    (this._streams ||= new Set()).add(ctrl);
    this._heard = Date.now();
    const request = start(ctrl.signal);
    let bubble = null; let working = this.add('tool dots', 'Let me check', true);
    working.setAttribute('role', 'status');
    let slow, between;
    const stopProgress = () => {
      clearTimeout(slow);
      if (between?.isConnected) this.stepSummary(between);
      between = null;
    };
    const progress = (line, label) => {
      clearTimeout(slow);
      this.emit({ phase: 'running', step: label + '…' });
      slow = setTimeout(() => {
        if (!line.isConnected || ctrl.signal.aborted) return;
        const waiting = 'Still working on your request';
        line.textContent = waiting + (line === working ? '' : '…');
        this.emit({ phase: 'running', step: waiting + '…' });
      }, 10000);
    };
    let answered = false;
    const tools = Object.create(null);


    let pending = '';
    const flush = () => { if (pending && bubble) { bubble.append(pending); this.scroll(); } pending = ''; };

    const done = () => { stopProgress(); flush(); working?.remove(); working = null; if (bubble) this.linkify(bubble); bubble = null; };
    let lost = false;
    let finished = false;
    this.live = (this.live || 0) + 1;
    progress(working, working.textContent);
    try {
      const response = await request;
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
      for (;;) {
        const { done: end, value } = await net(reader.read()); if (end) break;
        this._heard = Date.now();
        buffer += decoder.decode(value, { stream: true });
        let at;
        while ((at = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, at); buffer = buffer.slice(at + 1);
          if (!line.trim()) continue;
          let item; try { item = JSON.parse(line); } catch { continue; }
          if (item.type === 'turn' || item.type === 'queued') started = true;

          if (item.type === 'duplicate') { started = true; duplicate = true; }
          if (item.type === 'turn' && item.conversation_id && item.conversation_id !== this.cid) { this.cid = item.conversation_id; save(KEY, this.cid); if (sent) sent.cid = this.cid; }
          else if (item.type === 'text') {
            stopProgress();
            working?.remove(); working = null;
            if (!bubble) bubble = this.add('msg assistant', '');
            pending += item.delta; answered = true;
          } else if (item.type === 'retract') {

            pending = ''; bubble?.remove(); bubble = null; answered = false;
          } else if (item.type === 'tool') {
            done(); answered = false;
            tools[item.id] = this.step(tools[item.id], item.status, item.label, item.note);
            const active = Object.values(tools).reverse().find(row => row.isConnected && row.classList.contains('running'));
            if (active) progress(active.closest('details').querySelector('summary'), active.dataset.label);
            else if (tools[item.id].isConnected) {

              between = tools[item.id].closest('details');
              const line = between.querySelector('summary');
              line.className = 'busy';
              line.textContent = 'Putting it all together…';
              progress(line, 'Putting it all together');
            }
          } else if (item.type === 'cameras') { done(); this.cameras(item.entity_ids); }
          else if (item.type === 'navigate') { done(); this.go = item.path; }
          else if (item.type === 'look') { done(); this.look(item); }
          else if (item.type === 'changed') { done(); this.changeRow(item.change); this.emit({ phase: 'changed', change: item.change }); }
          else if (item.type === 'approval') { done(); answered = false; this.approval(item.items); this.emit({ phase: 'approval', items: this.waitingItems() }); }

          else if (item.type === 'approval_gone') this.dropRows(item.ids || []);
          else if (item.type === 'error') { done(); answered = false; this.add('err', item.message); }
          else if (item.type === 'next_turn') { done(); this.watch(item.turn_id); return; }
          else if (item.type === 'done') {
            finished = true;
            const preview = answered ? [...this.log.querySelectorAll('.msg.assistant')].pop()?.textContent || '' : '';
            done(); this.settle();

            const waiting = this.waitingItems();
            if (answered) this.feedback();
            this.emit({ phase: 'done', answered, preview, ...(waiting.length ? { waiting } : {}) });
            this.navigate();
          }
        }
        flush();
      }
      if (!started) unsure = true;
    } catch (e) {


      if (e?.offline) this.offline(() => this.stream(start, sent));
      else if (!started) {

        if (!dropped(e) && e?.message) { this.add('err', e.message); this.notSent(sent); } else unsure = true;
      }

      else if (!dropped(e) && e?.message && e.status !== 404) this.add('err', e.message); else lost = true;
    } finally {
      this._streams.delete(ctrl);
      done();
      this.live -= 1;
      if (!this.live) this.settle();
      if (unsure) this.checkSent(sent);
      else if (duplicate && this.cid === sent?.cid) { this._drawn = null; this.resync(); }
      else if (lost && this.cid) {


        this._base = null; this._recovering = true;
        clearTimeout(this._retry);
        this._retry = setTimeout(() => this.reconnect(), ctrl.signal.aborted ? 0 : 1500);
      } else if (!this.live && !finished) {

        const waiting = this.waitingItems();
        this.emit(waiting.length ? { phase: 'approval', items: waiting } : { phase: 'idle' });
      }
    }
  }




  approval(items) {
    this.dropRows(items.map((i) => i.id));
    const box = this.add('approval', '');
    const decisions = {};
    box.finish = () => {
      box.remove();
      const ids = Object.keys(decisions);
      if (!ids.length) return;
      const one = ids.length === 1 && decisions[ids[0]] === true;
      this.add('tool', one ? `Approved: ${box.labels[ids[0]]}` : 'Decided');
      this.send(decisions);
    };
    box.labels = {};
    for (const item of items) {
      box.labels[item.id] = item.label;
      const row = document.createElement('div'); row.className = 'row';
      row.dataset.id = item.id; row.dataset.label = item.label;
      const label = document.createElement('span'); label.textContent = item.label;
      const yes = document.createElement('button'); yes.className = 'yes'; yes.textContent = 'Approve';
      const no = document.createElement('button'); no.className = 'no'; no.textContent = 'Not now';
      const decide = (value) => {
        decisions[item.id] = value; row.className = 'decided';
        row.replaceChildren(Object.assign(document.createElement('span'), { textContent: `${value ? '✓' : '✗'} ${item.label}` }));

        this.emit({ phase: 'approval', items: this.waitingItems() });
        if (!box.querySelector('.row')) box.finish();
      };
      yes.addEventListener('click', () => decide(true)); no.addEventListener('click', () => decide(false));
      row.append(label, yes, no); box.appendChild(row);
    }
  }

  fileRow(name, kind, src) {
    this.log.querySelector('.empty')?.remove();
    const row = document.createElement('div'); row.className = 'file';
    if (src) { const img = Object.assign(document.createElement('img'), { src, alt: name, loading: 'lazy' }); row.appendChild(img); }
    else row.append(`📎 ${name}${kind === 'PDF' ? ' (PDF)' : ''}`);
    this.log.appendChild(row); this.scroll();
  }



  changeRow(change) {
    const row = document.createElement('div'); row.className = 'changed';
    row.append(Object.assign(document.createElement('span'), { textContent: `✦ ${change.summary}` }));
    const show = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Show' });
    show.addEventListener('click', () => showChange(change));
    const undo = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' });
    undo.addEventListener('click', () => this.undoChange(change, undo));
    row.append(show, undo);
    this.log.appendChild(row); this.scroll();
    setTimeout(() => highlightChange(change), 1200);
  }
  async undoChange(change, button) {
    button.disabled = true;
    try {
      await this.fetch('/api/agent/changes/undo', { method: 'POST', headers: { Accept: 'application/json' }, body: JSON.stringify({ id: change.id }) });
      button.replaceWith(Object.assign(document.createElement('span'), { textContent: 'Undone' }));
    } catch (e) {
      button.disabled = false; button.textContent = 'Undo';
      button.parentElement?.append(Object.assign(document.createElement('span'), { className: 'hint', textContent: said(e, "Couldn't reach your hub. Try Undo again.") }));
    }
  }

  newChat() { this.cid = null; save(KEY, null); this._drawn = null; this.log.innerHTML = '<div class="empty">Ask your rig anything.</div>'; }


  async openSettings() {
    const body = this.prefs.querySelector('.body');
    body.replaceChildren(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'Loading…' }));
    this.prefs.hidden = false;
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const section = (title) => body.appendChild(el('h3', { textContent: title }));
    const failed = (box) => box.replaceChildren(el('p', { className: 'hint', textContent: 'Couldn\'t load this right now.' }));
    const json = (path, pick) => this.fetch(path, { headers: { Accept: 'application/json' } }).then((r) => r.json()).then(pick).catch(() => null);
    const [level, notes, chats, prefs] = await Promise.all([
      agentLevel(this._hass),
      json('/api/agent/memory', (d) => d.notes || []),
      json('/api/agent/conversations', (d) => d.conversations || []),
      json('/api/agent/settings', (d) => d),
    ]);
    if (this.prefs.hidden) return;
    body.replaceChildren();

    const admin = agentAdmin;

    section('Your plan');
    body.appendChild(el('p', { className: 'hint', textContent: !admin
      ? 'ROAMiQ AI answers your questions. Changes need an administrator account.'
      : level === 'builder'
        ? 'ROAMiQ AI answers questions and makes changes for you.'
        : 'ROAMiQ AI answers questions. Upgrade to have it make changes for you.' }));

    section('Screen');
    if (!prefs) body.appendChild(el('p', { className: 'hint', textContent: 'Couldn\'t load this right now.' }));
    else if (!admin) {
      body.appendChild(el('p', { className: 'hint', textContent: prefs.see_screen
        ? 'ROAMiQ AI can see the page the chat is open on. An administrator account can change this.'
        : 'ROAMiQ AI can\'t see your screen. An administrator account can change this.' }));
    } else {
      const box = el('input', { type: 'checkbox', checked: !!prefs.see_screen });
      box.setAttribute('role', 'switch');
      const words = el('span', { className: 'what' }, 'Let ROAMiQ AI see this screen',
        el('p', { className: 'hint', textContent: 'Only the page the chat is open on. Cameras, maps and settings stay hidden.' }));
      box.addEventListener('change', async () => {
        box.disabled = true;
        try {
          const saved = await (await this.fetch('/api/agent/settings', { method: 'POST', headers: { Accept: 'application/json' }, body: JSON.stringify({ see_screen: box.checked }) })).json();
          box.checked = !!saved.see_screen;
        } catch { box.checked = !box.checked; }
        box.disabled = false;
      });
      body.appendChild(el('label', { className: 'item toggle' }, words, box));
    }

    section('What ROAMiQ AI remembers');
    const memBox = body.appendChild(el('div'));
    const drawNotes = (list) => {
      memBox.replaceChildren();

      if (!admin) { memBox.appendChild(el('p', { className: 'hint', textContent: 'Only an administrator account can see what ROAMiQ AI remembers.' })); return; }
      if (!list.length) memBox.appendChild(el('p', { className: 'hint', textContent: 'Nothing yet. Say "remember…" in a chat and it will keep it here.' }));
      list.forEach((note, i) => {
        const rm = el('button', { type: 'button', className: 'rm', textContent: 'Remove' });
        rm.setAttribute('aria-label', `Remove: ${note}`);
        rm.addEventListener('click', async () => {
          rm.disabled = true;
          try {
            drawNotes((await (await this.fetch(`/api/agent/memory?n=${i + 1}&text=${encodeURIComponent(note)}`, { method: 'DELETE', headers: { Accept: 'application/json' } })).json()).notes || []);
          } catch (e) { rm.disabled = false; rm.textContent = 'Try again'; }
        });
        memBox.appendChild(el('div', { className: 'item' }, el('span', { className: 'what', textContent: note }), rm));
      });
    };
    notes ? drawNotes(notes) : failed(memBox);

    section('Past chats');
    const chatBox = body.appendChild(el('div'));
    const drawChats = (list) => {
      chatBox.replaceChildren();
      if (!list.length) chatBox.appendChild(el('p', { className: 'hint', textContent: 'No chats yet.' }));
      for (const c of list) {
        const open = el('button', { type: 'button', className: 'open', textContent: c.title || 'Untitled chat' });
        open.addEventListener('click', async () => {
          this.prefs.hidden = true;
          this.cid = c.id; save(KEY, c.id); this._drawn = null;
          await this.restore();
        });
        const rm = el('button', { type: 'button', className: 'rm', textContent: 'Delete' });
        rm.setAttribute('aria-label', `Delete chat: ${c.title || 'Untitled chat'}`);
        rm.addEventListener('click', async () => {
          rm.disabled = true;
          try {
            await this.fetch(`/api/agent/conversations?id=${encodeURIComponent(c.id)}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
            if (c.id === this.cid) this.newChat();
            drawChats(list.filter((x) => x.id !== c.id));
          } catch { rm.disabled = false; rm.textContent = 'Try again'; }
        });
        chatBox.appendChild(el('div', { className: 'item' }, open, el('span', { className: 'when', textContent: when(c.updated) }), rm));
      }
    };
    chats ? drawChats(chats) : failed(chatBox);

    section('Recent changes');
    const changeBox = body.appendChild(el('div'));
    const changes = await this.fetch('/api/agent/changes', { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((d) => d.changes || []).catch(() => null);
    if (!changes) failed(changeBox);
    else if (!changes.length) changeBox.appendChild(el('p', { className: 'hint', textContent: 'Dashboard changes ROAMiQ AI makes show here, with Undo.' }));
    else for (const c of changes) {
      const show = el('button', { type: 'button', className: 'rm', textContent: 'Show' });
      show.addEventListener('click', () => { this.prefs.hidden = true; showChange(c); });
      const acts = [show];
      if (c.undone) acts.push(el('span', { className: 'when', textContent: 'Undone' }));
      else if (admin) {
        const undo = el('button', { type: 'button', className: 'rm', textContent: 'Undo' });
        undo.addEventListener('click', () => this.undoChange(c, undo));
        acts.push(undo);
      }
      changeBox.appendChild(el('div', { className: 'item' }, el('span', { className: 'what', textContent: c.summary }), el('span', { className: 'when', textContent: when(c.at) }), ...acts));
    }

    section('Ideas you sent');
    const ideaBox = body.appendChild(el('div'));
    const ideas = await json('/api/agent/suggestions', (d) => d.ideas || []);
    if (!ideas) failed(ideaBox);
    else if (!ideas.length) ideaBox.appendChild(el('p', { className: 'hint', textContent: 'Ideas ROAMiQ AI sends to the ROAMiQ team show here.' }));
    else for (const idea of ideas) {
      ideaBox.appendChild(el('div', { className: 'item' }, el('span', { className: 'what', textContent: idea.title }), el('span', { className: 'when', textContent: when(idea.at) })));
    }

    section('Erase');
    if (!admin) {
      body.appendChild(el('p', { className: 'hint', textContent: 'An administrator account can erase what ROAMiQ AI remembers. You can delete your own chats above.' }));
      return;
    }
    const eraseBox = body.appendChild(el('div'));
    const erase = el('button', { type: 'button', className: 'erase', textContent: 'Erase all memories and chats' });
    erase.addEventListener('click', () => {
      const go = el('button', { type: 'button', className: 'go', textContent: 'Erase' });
      const cancel = el('button', { type: 'button', className: 'cancel', textContent: 'Cancel' });
      eraseBox.replaceChildren(el('div', { className: 'confirm' },
        el('span', { textContent: 'Erase everything ROAMiQ AI remembers and every chat on this Hub? This can\'t be undone.' }),
        el('div', { className: 'row' }, go, cancel)));
      cancel.addEventListener('click', () => eraseBox.replaceChildren(erase));
      go.addEventListener('click', async () => {
        go.disabled = true;
        try {
          await this.fetch('/api/agent/everything', { method: 'DELETE', headers: { Accept: 'application/json' } });
          this.newChat(); drawNotes([]); drawChats([]);
          eraseBox.replaceChildren(el('p', { className: 'hint', textContent: 'Erased.' }));
        } catch { go.disabled = false; go.textContent = 'Try again'; }
      });
    });
    eraseBox.appendChild(erase);
  }



  feedback() {
    this.log.querySelectorAll('.fb').forEach((el) => el.remove());
    const cid = this.cid; if (!cid) return;
    const box = this.add('fb', '');
    const down = Object.assign(document.createElement('button'), { type: 'button', className: 'down', textContent: '\u{1F44E}', title: 'This answer was wrong' });
    down.setAttribute('aria-label', 'This answer was wrong');
    box.appendChild(down);
    const post = (note) => {
      box.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Thanks. We\'ll look into it.' }));
      this.fetch('/api/agent/feedback', { method: 'POST', headers: { Accept: 'application/json' }, body: JSON.stringify({ conversation_id: cid, ...(note ? { note } : {}) }) })
        .catch(() => { box.firstChild.textContent = 'Couldn\'t send that right now.'; });
    };
    down.addEventListener('click', () => {
      const input = Object.assign(document.createElement('input'), { type: 'text', maxLength: 1000, placeholder: 'What went wrong? (optional)' });
      input.setAttribute('aria-label', 'What went wrong?');
      const sendNote = Object.assign(document.createElement('button'), { type: 'button', className: 'act yes', textContent: 'Send' });
      const skip = Object.assign(document.createElement('button'), { type: 'button', className: 'act no', textContent: 'Skip' });

      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); post(input.value.trim()); } else if (e.key === 'Escape') post('');
      });
      sendNote.addEventListener('click', () => post(input.value.trim()));
      skip.addEventListener('click', () => post(''));
      box.replaceChildren(input, sendNote, skip);
      input.focus();
      this.scroll();
    });
  }
}
if (!customElements.get('roamiq-ai-agent-card')) customElements.define('roamiq-ai-agent-card', RoamiqAiAgentCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'roamiq-ai-agent-card', name: 'ROAMiQ AI', description: 'Chat with your rig.' });



function consoleRoles(config) {
  const roles = {};
  const walk = (value, path) => {
    if (typeof value === 'string') {
      if (/^[a-z_]+\.[a-z0-9_]+$/.test(value) && path) (roles[path] = roles[path] || []).push(value);
    } else if (Array.isArray(value)) value.forEach((v) => walk(v, path));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) if (!['type', 'logo', 'tabs', 'ai'].includes(k)) walk(v, path ? `${path}.${k}` : k);
    }
  };
  walk(config || {}, '');
  return Object.keys(roles).length ? roles : null;
}






const STORE_SLUG = '19057911_roamiq_cloud';
const HUB_SLUG = /(?:^|_)roamiq_cloud$/;
const NOT_SET_UP = 'ROAMiQ AI isn\'t set up on this hub yet.';
const NOT_RUNNING = 'ROAMiQ AI isn\'t running on this hub right now.';
const TWICE = 'ROAMiQ AI is installed twice on this hub. Contact ROAMiQ support.';
const NOT_FOR_ACCOUNT = 'ROAMiQ AI isn\'t available to this account yet. An administrator account can update ROAMiQ Cloud to turn it on.';
export async function findHubAddon(hass) {
  const slugs = [];
  const add = (slug) => { if (typeof slug === 'string' && HUB_SLUG.test(slug) && !slugs.includes(slug)) slugs.push(slug); };
  try {
    const list = await hass.callWS({ type: 'supervisor/api', endpoint: '/addons', method: 'get' });
    for (const a of list?.addons || list?.data?.addons || []) add(a?.slug);
  } catch {   }
  add(STORE_SLUG);
  for (const [path, panel] of Object.entries(hass.panels || {})) { add(panel?.config?.addon); add(path); }
  const found = [];
  let denied = false;
  for (const slug of slugs) {
    let info = null, legacy = false;
    try {
      info = await hass.callWS({ type: 'supervisor/ingress/info', slug });
    } catch (e) {
      if (e?.code === 'unknown_command') {
        legacy = true;
        try { const d = await hass.callWS({ type: 'supervisor/api', endpoint: `/addons/${slug}/info`, method: 'get' }); info = d?.data || d; } catch {   }
      } else if (e?.code === 'unauthorized') denied = true;
    }
    if (info && typeof info === 'object') found.push({ slug: info.slug || slug, state: info.state, ingress_url: info.ingress_url, legacy });
  }
  if (!found.length) throw new Error(denied ? NOT_FOR_ACCOUNT : NOT_SET_UP);

  const running = found.filter((a) => a.state === 'started');
  if (running.length > 1) throw new Error(TWICE);
  if (!running[0]?.ingress_url) throw new Error(NOT_RUNNING);
  return running[0];
}
export async function openIngressSession(hass, addon) {
  const s = addon.legacy
    ? await hass.callWS({ type: 'supervisor/api', endpoint: '/ingress/session', method: 'post' })
    : await hass.callWS({ type: 'supervisor/ingress/session', slug: addon.slug });
  const sid = s?.session || s?.data?.session;
  if (!sid) throw new Error(OFFLINE);
  return sid;
}




const hubAccess = { base: null, addon: null, at: 0 };
export async function agentFetch(hass, path, init = {}, retried = false) {
  if (!hubAccess.base || Date.now() - hubAccess.at > 10 * 60 * 1000) {
    hubAccess.addon ||= await findHubAddon(hass);
    const sid = await openIngressSession(hass, hubAccess.addon);
    document.cookie = `ingress_session=${sid};path=/api/hassio_ingress/;SameSite=Strict${location.protocol === 'https:' ? ';Secure' : ''}`;
    hubAccess.base = hubAccess.addon.ingress_url.replace(/\/$/, '');
    hubAccess.at = Date.now();
  }
  const response = await fetch(hubAccess.base + path, { credentials: 'same-origin', cache: 'no-store', ...init,
    headers: { 'Content-Type': 'application/json', 'X-RoamIQ-Agent': '1', ...(init.headers || {}) } });
  if ((response.status === 401 || response.status === 403) && !retried) {
    let body = null;
    try { body = await response.clone().json(); } catch {   }
    if (!body?.error) {
      hubAccess.base = null; hubAccess.addon = null;
      return agentFetch(hass, path, init, true);
    }
  }
  return response;
}






let agentAdmin = true;
export const isAgentAdmin = () => agentAdmin;
let levelCheck = null;
export function agentLevel(hass) {
  if (!hass?.callWS) return Promise.resolve('none');
  if (levelCheck && Date.now() - levelCheck.at < 10 * 60 * 1000) return levelCheck.promise;
  const probe = Object.create(RoamiqAiAgentCard.prototype);
  probe._hass = hass;
  const promise = probe.fetch('/api/agent/status').then((r) => r.json())
    .then((d) => { agentAdmin = d?.admin !== false; return d?.ai === 'assistant' || d?.ai === 'builder' ? d.ai : 'none'; })

    .catch(() => { if (levelCheck?.promise === promise) levelCheck = null; return 'none'; });
  levelCheck = { at: Date.now(), promise };
  return promise;
}






export const SPOT = 'roamiq-ai-float:spot';
export const MARGIN = 8;
export const SIDE_GAP = 16;
const DRAG_PX = 8;
const NO_SPOT = { left: '', right: '', top: '', bottom: '' };


export function readSpot(raw) {
  let s = raw;
  try { if (typeof raw === 'string') s = JSON.parse(raw); } catch { return null; }
  if (!s || (s.side !== 'left' && s.side !== 'right') || !Number.isFinite(s.y)) return null;
  return { side: s.side, y: Math.max(0, s.y) };
}

export function clampBox(x, y, size, view) {
  const i = view.inset || {};
  const minX = MARGIN + (i.l || 0), maxX = view.w - size.w - MARGIN - (i.r || 0);
  const minY = MARGIN + (i.t || 0), maxY = view.h - size.h - MARGIN - (i.b || 0);
  return { x: Math.max(minX, Math.min(x, maxX)), y: Math.max(minY, Math.min(y, maxY)) };
}

export function placeSpot(spot, size, view) {
  const i = view.inset || {};
  const fromSide = SIDE_GAP + ((spot.side === 'left' ? i.l : i.r) || 0);
  const left = spot.side === 'left' ? fromSide : view.w - size.w - fromSide;
  const box = clampBox(left, view.h - size.h - spot.y, size, view);
  return { side: spot.side, x: spot.side === 'left' ? box.x : view.w - size.w - box.x, bottom: view.h - size.h - box.y };
}

export function snapSpot(x, y, size, view) {
  const box = clampBox(x, y, size, view);
  return { side: box.x + size.w / 2 < view.w / 2 ? 'left' : 'right', y: Math.round(view.h - size.h - box.y) };
}
function viewNow() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const inset = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  probe.remove();
  return { w: innerWidth, h: innerHeight, inset };
}




export function dockable(el, home = NO_SPOT) {
  let drag = null, droppedAt = 0;
  const place = () => {
    if (drag?.moving) return;
    const spot = readSpot(load(SPOT));
    if (!spot) { Object.assign(el.style, NO_SPOT, home); return; }
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const p = placeSpot(spot, { w: r.width, h: r.height }, viewNow());
    Object.assign(el.style, { left: p.side === 'left' ? `${p.x}px` : 'auto', right: p.side === 'right' ? `${p.x}px` : 'auto', top: 'auto', bottom: `${p.bottom}px` });
  };
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    if (drag || e.button > 0) return;
    droppedAt = 0;
    const pressed = e.composedPath?.()[0]?.closest?.('button');
    if (pressed && pressed !== el) return;
    const r = el.getBoundingClientRect();
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: r.left, y: r.top, left: r.left, top: r.top, size: { w: r.width, h: r.height }, moving: false };
    try { el.setPointerCapture(e.pointerId); } catch {   }
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moving && Math.hypot(dx, dy) < DRAG_PX) return;
    if (!drag.moving) { drag.moving = true; drag.view = viewNow(); }
    const box = clampBox(drag.left + dx, drag.top + dy, drag.size, drag.view);
    drag.x = box.x; drag.y = box.y;
    Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, right: 'auto', bottom: 'auto' });
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moving) return;
    const spot = snapSpot(d.x, d.y, d.size, d.view);
    try { localStorage.setItem(SPOT, JSON.stringify(spot)); } catch {   }
    droppedAt = Date.now();
    place();
    dispatchEvent(new CustomEvent(SPOT, { detail: spot }));
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => {
    if (Date.now() - droppedAt < 400) { droppedAt = 0; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('resize', place);
  addEventListener(SPOT, place);
  place();
  return place;
}





const FLOAT = 'roamiq-ai-float';
const KEEP_MS = 15 * 60 * 1000;
const WIDE = 700;

const QUICK = /^(Turn on|Turn off|Set|Press|Heat)\b/;

class RoamiqAiFloat extends HTMLElement {
  static get() { return document.querySelector(FLOAT) || document.body.appendChild(document.createElement(FLOAT)); }

  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        /* Dashboard controls (camera badges/channels use 10–20) must stay behind the chat,
           including its minimized approval bubble. Stay below automation modals (100)
           and fullscreen camera overlays (999). */
        :host { position:fixed; z-index:99; inset:auto; font-family:var(--paper-font-body1_-_font-family, Roboto, system-ui, sans-serif); }
        /* Keep the composer above the home indicator and, in the ROAMiQ iOS app, its floating hub pill
           (the app adds the pill's lane to the bottom safe area). The background still runs to the edge. */
        .panel { position:fixed; display:flex; flex-direction:column; background:var(--card-background-color, #fff); box-shadow:0 8px 32px rgba(0,0,0,.28); padding-bottom:env(safe-area-inset-bottom); }
        .panel[hidden], .bubble[hidden] { display:none; }
        .panel.wide { top:0; right:0; bottom:0; width:var(--w); border-left:1px solid var(--divider-color); }
        .panel.sheet { left:0; right:0; bottom:0; height:var(--h); border-radius:20px 20px 0 0; transition:height .2s ease; }
        .grab { display:flex; justify-content:center; padding:8px 0 2px; touch-action:none; cursor:grab; }
        .grab i { width:40px; height:5px; border-radius:3px; background:var(--divider-color, #ccc); }
        .panel.wide .grab { display:none; }
        .panel roamiq-ai-agent-card { flex:1; min-height:0; display:block; }
        * { box-sizing:border-box; }
        .bubble { position:fixed; bottom:calc(20px + env(safe-area-inset-bottom)); display:flex; flex-direction:column; justify-content:center; gap:8px; max-width:min(340px, calc(100vw - 120px));
          padding:10px 16px; min-height:44px; border-radius:22px; border:1px solid var(--divider-color); background:var(--card-background-color, #fff);
          color:var(--primary-text-color); box-shadow:0 4px 18px rgba(0,0,0,.25); cursor:pointer; font:inherit; text-align:left;
          user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; }
        .bubble.right { right:96px; }
        .bubble.left { left:16px; }
        .bubble.ask { border-color:#f5a623; box-shadow:0 0 0 2px #f5a62366, 0 4px 18px rgba(0,0,0,.25); border-radius:16px; cursor:default; }
        .line { display:flex; align-items:center; gap:10px; min-width:0; }
        .text { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14px; }
        .orb { flex:none; width:14px; height:14px; border-radius:50%; background:radial-gradient(circle at 35% 35%, #7fe0ff, #00bfff 55%, #0077aa); }
        .orb.busy { animation:pulse 1.2s ease-in-out infinite; }
        @keyframes pulse { 50% { transform:scale(.7); opacity:.6; } }
        .dot { flex:none; width:10px; height:10px; border-radius:50%; background:#00bfff; }
        .tag { flex:none; font-size:11px; padding:1px 8px; border-radius:10px; background:rgba(255,152,0,.2); }
        .acts { display:flex; gap:8px; }
        .acts button { min-height:44px; min-width:44px; border:none; border-radius:22px; padding:0 18px; font:inherit; cursor:pointer; }
        .acts .yes { background:var(--primary-color, #03a9f4); color:var(--text-primary-color, #fff); }
        .acts .no { background:var(--secondary-background-color, #eee); color:var(--primary-text-color); }
        .bubble:focus-visible, .acts button:focus-visible { outline:2px solid #00bfff; outline-offset:2px; }
        .sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
        @media (prefers-reduced-motion: reduce) { .orb.busy { animation:none; } .panel.sheet { transition:none; } }
      </style>
      <section class="panel" role="complementary" aria-label="ROAMiQ AI chat" hidden><div class="grab" aria-hidden="true"><i></i></div></section>
      <div class="bubble" hidden></div>
      <div class="sr" aria-live="polite"></div><div class="sr" aria-live="assertive"></div>`;
    this.panel = root.querySelector('.panel');
    this.bubble = root.querySelector('.bubble');
    this.placeBubble = dockable(this.bubble);
    [this.polite, this.urgent] = root.querySelectorAll('.sr');
    this.state = { running: false, step: '', items: null, unread: false, preview: '', note: '' };
    this.mode = 'closed';
    this.size = 'half';
    this.card = document.createElement('roamiq-ai-agent-card');
    this.card.embedded = true; this.card.floating = true;
    this.card.setConfig({ height: '100%', title: 'ROAMiQ AI' });
    this.panel.appendChild(this.card);
    this.card.addEventListener('agent-state', (e) => this.onState(e.detail));
    this.card.addEventListener('minimize-chat', () => this.minimize());
    this.card.addEventListener('close-chat', () => this.close());

    this.card.addEventListener('hass-more-info', (e) => {
      e.stopPropagation();
      document.querySelector('home-assistant')?.dispatchEvent(new CustomEvent('hass-more-info', { detail: e.detail, bubbles: true, composed: true }));
      this.minimize();
    });
    this.panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.minimize(); } });
    this.panel.addEventListener('focusin', (e) => { if (!this.wide && e.composedPath()[0]?.tagName === 'TEXTAREA') this.setSize('full'); });
    this.panel.addEventListener('focusout', (e) => { if (!this.wide && e.composedPath()[0]?.tagName === 'TEXTAREA' && !e.composedPath()[0].value) this.setSize('half'); });
    this.grab();
    addEventListener('resize', () => this.layout());

    this.timer = setInterval(() => this.tick(), 3000);
    let saved = null; try { saved = JSON.parse(localStorage.getItem(FLOAT) || 'null'); } catch {   }
    this.at = saved?.at || 0;
    if (saved && saved.mode !== 'closed' && Date.now() - this.at < KEEP_MS) this.show('min');
  }

  get wide() { return innerWidth >= WIDE; }
  get busy() { return this.state.running || !!this.state.items; }
  set hass(hass) { this._hass = hass; if (this.mode !== 'closed') this.card.hass = hass; }
  appHass() { return document.querySelector('home-assistant')?.hass || this._hass; }


  grab() {
    const handle = this.panel.querySelector('.grab'); let y0 = null;
    handle.addEventListener('pointerdown', (e) => { y0 = e.clientY; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener('pointerup', (e) => {
      if (y0 === null) return; const dy = e.clientY - y0; y0 = null;
      if (dy > 50) this.size === 'full' ? this.setSize('half') : this.minimize();
      else if (dy < -50 || Math.abs(dy) < 8) this.setSize(this.size === 'full' ? 'half' : 'full');
    });
  }
  setSize(size) { this.size = size; this.layout(); }

  open(seed, roles) {
    if (roles) this.card.roles = roles;
    const wasOpen = this.mode === 'open';
    this.show('open');
    if (seed) this.card.seed = seed;
    this.state.unread = false; this.state.note = '';
    if (!wasOpen) requestAnimationFrame(() => {

      const input = this.card.shadowRoot?.querySelector('textarea');
      if (matchMedia('(pointer: fine)').matches) input?.focus(); else this.card.shadowRoot?.querySelector('.title')?.focus?.();
    });
    this.render();
  }
  minimize() { if (this.mode === 'closed') return; this.show('min'); this.bubble.focus(); }

  close() { this.busy ? this.minimize() : this.show('closed'); }

  show(mode) {
    this.mode = mode;
    if (mode !== 'closed') this.card.hass = this.appHass();
    if (mode === 'open') this.state.unread = false;
    this.touch();
    this.layout();
    this.render();
  }
  touch() {
    if (this.mode !== 'closed') this.at = Date.now();
    try { localStorage.setItem(FLOAT, JSON.stringify({ mode: this.mode, at: this.at })); } catch {   }
  }

  layout() {
    const open = this.mode === 'open', wide = this.wide;
    this.panel.hidden = !open;
    this.panel.className = `panel ${wide ? 'wide' : 'sheet'}`;
    this.panel.style.setProperty('--w', innerWidth >= 1280 ? '400px' : '360px');
    this.panel.style.setProperty('--h', this.size === 'full' ? 'calc(100% - 24px)' : '55%');

    dispatchEvent(new CustomEvent(FLOAT, { detail: { visible: this.mode !== 'closed', panel: open && wide ? parseInt(this.panel.style.getPropertyValue('--w'), 10) : 0 } }));
  }

  tick() {
    if (this.mode === 'closed') return;
    const hass = this.appHass(); if (hass && hass !== this.card._hass) this.card.hass = hass;

    if (this.mode === 'min' && !this.busy && Date.now() - this.at > KEEP_MS) this.show('closed');
  }

  onState(s) {
    const st = this.state;


    if (s.phase === 'running') { st.running = true; st.step = s.step || ''; st.note = ''; }
    else if (s.phase === 'approval') {
      st.running = false; st.items = s.items?.length ? s.items : null;
      if (st.items) {
        this.urgent.textContent = `ROAMiQ AI needs your OK: ${st.items.map((i) => i.label).join(', ')}`;
        if (this.mode === 'closed') this.show('min');
      }
    } else if (s.phase === 'done') {
      st.running = false; st.items = s.waiting?.length ? s.waiting : null; st.step = '';
      if (s.answered) {
        this.polite.textContent = 'ROAMiQ AI replied';
        if (this.mode !== 'open') {
          st.unread = true; st.preview = (s.preview || '').replace(/\s+/g, ' ').trim();
          clearTimeout(this.previewTimer);
          this.previewTimer = setTimeout(() => { st.preview = ''; this.render(); }, 6000);
        }
      }
    } else if (s.phase === 'idle') { st.running = false; }
    else if (s.phase === 'navigated') {

      if (!this.wide && this.mode === 'open') { st.note = `Opened ${this.pageName(s.path)}`; this.show('min'); }
    }
    if (s.phase === 'running' && st.wasApproval && !this.wide && this.size === 'full') this.setSize('half');
    st.wasApproval = s.phase === 'approval';
    this.touch();
    this.render();
  }
  pageName(path) {
    const key = String(path || '').split('/')[1] || '';
    const panel = this.appHass()?.panels?.[key];
    const name = panel?.title || key.replace(/^roamiq-/, '').replace(/[-_]/g, ' ');
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'the screen';
  }


  render() { this.fill(); if (!this.bubble.hidden) this.placeBubble(); }
  fill() {
    const b = this.bubble, st = this.state;
    b.hidden = this.mode !== 'min';
    b.className = `bubble ${this.wide ? 'right' : 'left'}`;
    if (b.hidden) return;
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const practice = this.card.practice ? el('span', { className: 'tag', textContent: 'Practice' }) : '';
    const line = (orb, text) => el('div', { className: 'line' }, orb, el('span', { className: 'text', textContent: text }), practice);
    b.onclick = () => this.open(); b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.open(); } };
    b.setAttribute('role', 'button'); b.tabIndex = 0; b.setAttribute('aria-label', 'Open ROAMiQ AI chat');
    if (st.items?.length && !st.running) {
      b.classList.add('ask'); b.onclick = null; b.onkeydown = null; b.removeAttribute('role'); b.removeAttribute('aria-label'); b.tabIndex = -1;
      const one = st.items.length === 1 && QUICK.test(st.items[0].label);
      const yes = el('button', { type: 'button', className: 'yes', textContent: one ? 'Approve' : 'Review' });
      const kids = [line(el('i', { className: 'orb' }), one ? `${st.items[0].label}?` : st.items.length === 1 ? `Needs your OK: ${st.items[0].label}` : `${st.items.length} changes need your OK`), el('div', { className: 'acts' }, yes)];
      if (one) {
        const no = el('button', { type: 'button', className: 'no', textContent: 'Not now' });
        kids[1].appendChild(no);
        const { id, label } = st.items[0];

        const decide = (e, value) => { e.stopPropagation(); st.items = null; this.card.decide({ [id]: value }, `${value ? 'Approved' : 'Not now'}: ${label}`); this.render(); };
        yes.onclick = (e) => decide(e, true);
        no.onclick = (e) => decide(e, false);
      } else yes.onclick = (e) => { e.stopPropagation(); this.open(); };
      b.replaceChildren(...kids);
      return;
    }
    if (st.running) return b.replaceChildren(line(el('i', { className: 'orb busy' }), st.step || 'Working on it'));
    if (st.note) return b.replaceChildren(line(el('i', { className: 'orb' }), st.note));
    if (st.unread) return b.replaceChildren(line(el('i', { className: 'dot' }), st.preview || 'New answer'));
    b.replaceChildren(line(el('i', { className: 'orb' }), 'ROAMiQ AI'));
  }
}
if (!customElements.get(FLOAT)) customElements.define(FLOAT, RoamiqAiFloat);




export function installConsoleAgent(Console, html, nothing) {
  const proto = Console.prototype;
  const old = { open: proto._openChat, send: proto._send, overlay: proto._chatOverlay, dock: proto._mvpDock, panel: proto._mvpPanel,
    refresh: proto._mvpRefresh, mic: proto._mvpMicBtn, settings: proto._mvpSettingsOpen };
  const on = (c) => !c._config?.demo && (c._agentLevel === 'assistant' || c._agentLevel === 'builder');

  if (old.refresh) proto._mvpRefresh = function () {
    const first = old.refresh.call(this);
    if (!this._config?.demo) {
      agentLevel(this.hass).then((level) => {
        this._agentLevel = level;
        if (!on(this)) return;
        const s = this._mvpState(); s.checked = true; s.loading = false; s.status = { enabled: true }; this.requestUpdate();
      });
    }
    return first;
  };


  const consoles = new Set();
  let floatState = { visible: false, panel: 0 };
  addEventListener(FLOAT, (e) => {
    floatState = e.detail;
    for (const c of consoles) {
      if (!c.isConnected) { consoles.delete(c); continue; }
      c.style.transition = 'margin-right .2s ease';
      c.style.marginRight = floatState.panel ? `${floatState.panel}px` : '';
      c.requestUpdate();
    }
  });
  const float = (c) => {
    consoles.add(c);
    const f = RoamiqAiFloat.get();
    f.hass = c.hass;
    return f;
  };
  if (old.dock) proto._mvpDock = function () {
    if (!on(this)) return old.dock.call(this);
    consoles.add(this);
    if (floatState.visible) return nothing;
    return html`<div class="askdock"><button class="askpill" aria-label="Ask ROAMiQ" @click=${() => this._openChat()}><i class="orb sm"></i><span>Ask about your rig…</span></button></div>`;
  };
  if (old.panel) proto._mvpPanel = function () { return on(this) ? nothing : old.panel.call(this); };
  if (old.mic) proto._mvpMicBtn = function () { return on(this) ? nothing : old.mic.call(this); };
  if (old.settings) proto._mvpSettingsOpen = function () { return on(this) ? this._openChat() : old.settings.call(this); };
  proto._openChat = function (seed) {
    if (!on(this)) return old.open?.call(this, seed);
    float(this).open(seed || '', consoleRoles(this._config));
  };
  proto._send = function (text) {
    if (!on(this)) return old.send?.call(this, text);
    this._openChat(text || this._chat?.draft || '');
  };
  proto._chatOverlay = function () {
    if (!on(this)) return old.overlay ? old.overlay.call(this) : nothing;

    float(this);
    return nothing;
  };
}
