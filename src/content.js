// content.js - Claude Usage Tracker
// CSS is inlined into the Shadow DOM so we never depend on an external
// stylesheet loading (which can fail silently under strict CSPs).

(() => {
  const HOST_ID = 'cut-usage-host';

  const WIDGET_CSS = `
:host, .widget { all: initial; }

.widget {
  --blue:    #2c84db;
  --amber:   #c98a3a;
  --red:     #c85b5b;
  --surface: rgba(0, 0, 0, 0.025);
  --hover:   rgba(0, 0, 0, 0.05);
  --border:  rgba(0, 0, 0, 0.08);
  --track:   rgba(0, 0, 0, 0.07);
  --text:    #1f1f1e;
  --muted:   rgba(31, 31, 30, 0.50);
  --muted-2: rgba(31, 31, 30, 0.70);

  display: block;
  box-sizing: border-box;
  width: 100%;
  max-width: 780px;
  margin: 6px auto 8px;
  padding: 8px 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", "Helvetica Neue", sans-serif;
  font-size: 12px;
  color: var(--text);
  line-height: 1.35;
  -webkit-font-smoothing: antialiased;
}

.widget.theme-dark {
  --blue:    #5fa6ec;
  --amber:   #d9a562;
  --red:     #e98080;
  --surface: rgba(255, 255, 255, 0.035);
  --hover:   rgba(255, 255, 255, 0.065);
  --border:  rgba(255, 255, 255, 0.09);
  --track:   rgba(255, 255, 255, 0.10);
  --text:    #ecebe8;
  --muted:   rgba(236, 235, 232, 0.50);
  --muted-2: rgba(236, 235, 232, 0.72);
}

* { box-sizing: border-box; }

.widget {
  display: flex;
  gap: 12px;
  align-items: center;
  container-type: inline-size;
  padding: 9px 12px;
  --muted: #63615d;
}
.widget.theme-dark {
  --muted: #bbb9b4;
  --blue: #80c6f7;
  --amber: #ffc163;
  --red: #ff8681;
  --track: #484746;
}
.actions { display: flex; gap: 4px; }
.btn {
  appearance: none;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--muted-2);
  border-radius: 6px;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  margin: 0;
  font: inherit;
  transition: color 120ms ease, border-color 120ms ease, background 120ms ease;
}
.btn:hover { color: var(--text); border-color: var(--muted-2); background: var(--hover); }
.btn:active { transform: scale(0.96); }
.btn:focus-visible { outline: 2px solid var(--blue); outline-offset: 1px; }
.btn svg { display: block; width: 12px; height: 12px; }
.btn.refresh.spinning svg { animation: cut-spin 600ms ease; }
@keyframes cut-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

.bars {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 22px;
}
.row { flex: 1; min-width: 0; position: relative; }
.row:not([hidden]) ~ .row::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 -11px;
  width: 1px;
  background: var(--border);
}
.row-head {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 5px;
  font-variant-numeric: tabular-nums;
}
.label { font-weight: 500; }
.pct { font-weight: 700; }
.reset { color: var(--muted); font-size: 11px; white-space: nowrap; }
.reset:not(:empty)::before {
  content: '';
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: 4px;
  border: 1px solid currentColor;
  border-radius: 50%;
  vertical-align: -1px;
  background: linear-gradient(currentColor,currentColor) 4px 1px/1px 4px no-repeat,
              linear-gradient(currentColor,currentColor) 4px 4px/3px 1px no-repeat;
}
.track {
  width: 100%;
  height: 4px;
  background: var(--track);
  border-radius: 999px;
  overflow: hidden;
  display: block;
}
.fill {
  height: 100%;
  width: 0%;
  background: var(--blue);
  border-radius: 999px;
  transition: width 500ms cubic-bezier(0.2, 0.8, 0.2, 1), background-color 200ms ease;
  display: block;
}
.row[data-level="ok"] .fill      { background: var(--blue); }
.row[data-level="warn"] .fill    { background: var(--amber); }
.row[data-level="danger"] .fill  { background: var(--red); }
.row[data-level="unknown"] .fill { background: var(--track); }
.status { flex: 1; color: var(--muted); font-size: 11px; overflow-wrap: anywhere; }
.status[data-kind="error"] { color: var(--red); }
.bars:has(.row:not([hidden])) + .status, .bars:not(:has(.row:not([hidden]))),
.widget.collapsed .bars, .widget.collapsed .status, .widget.collapsed .actions > :not(.toggle) {
  display: none;
}
.widget.collapsed { padding: 3px 8px; justify-content: space-between; }
.summary { display: none; }
.collapsed .summary { display: block; }
.collapsed .toggle svg { transform: rotate(180deg); }
@container (max-width: 595px) {
  .bars:has(.row:nth-child(3):not([hidden])) { flex-direction: column; gap: 8px; }
  .row::before { display: none; }
}
@container (max-width: 420px) {
  .bars { flex-direction: column; gap: 8px; }
  .actions { flex-direction: column; }
  .btn { width: 24px; height: 24px; }
}
@media (prefers-reduced-motion: reduce) {
  .widget * { transition: none; animation: none !important; }
}
`;

  let collapsed = false;
  let clockTimer;
  let refreshTimer = null;
  const { sendMessage, errorMessage, updateRow } = Tracker;
  let settings = { ...Tracker.defaults };

  function isDarkTheme() {
    const html = document.documentElement;
    const mode = html.getAttribute('data-mode') || html.getAttribute('data-theme');
    if (mode === 'light' || mode === 'dark') return mode === 'dark';
    if (html.classList.contains('light')) return false;
    if (html.classList.contains('dark')) return true;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // ───────── composer detection ───────────────────────────────────────────

  function findComposerWrapper() {
    const editor = document.querySelector(
      'div[contenteditable="true"][role="textbox"], div.ProseMirror[contenteditable="true"]'
    );
    if (!editor) return null;

    let el = editor;
    for (let i = 0; i < 10 && el && el.parentElement; i++) {
      el = el.parentElement;
      if (el.tagName === 'FORM' || el.tagName === 'FIELDSET') return el;
    }
    return editor.closest('[data-testid]') || editor.parentElement?.parentElement || editor.parentElement;
  }

  // ───────── widget build ─────────────────────────────────────────────────

  function buildShadowRoot() {
    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all: initial; display: block; width: 100%; contain: layout style;';

    const shadow = host.attachShadow({ mode: 'open' });

    // Inline style - no external fetch, never fails
    const style = document.createElement('style');
    style.textContent = WIDGET_CSS;
    shadow.appendChild(style);

    const root = document.createElement('div');
    root.className = 'widget' + (isDarkTheme() ? ' theme-dark' : '');
    root.innerHTML = `
      <span class="summary">Claude usage</span>
      <div class="bars">
        <div class="row" hidden data-key="fiveHour">
          <div class="row-head">
            <span class="label">5-hour</span>
            <span class="pct">—</span>
            <span class="reset"></span>
          </div>
          <div class="track"><div class="fill"></div></div>
        </div>
        <div class="row" hidden data-key="sevenDay">
          <div class="row-head">
            <span class="label">Weekly</span>
            <span class="pct">—</span>
            <span class="reset"></span>
          </div>
          <div class="track"><div class="fill"></div></div>
        </div>
        <div class="row" hidden data-key="sevenDayOpus">
          <div class="row-head">
            <span class="label">Opus</span>
            <span class="pct">—</span>
            <span class="reset"></span>
          </div>
          <div class="track"><div class="fill"></div></div>
        </div>
      </div>
      <div class="status" aria-live="polite"></div>
        <div class="actions">
          <button class="btn settings" title="Settings" aria-label="Settings" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
          <button class="btn refresh" title="Refresh" aria-label="Refresh" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
          </button>
          <button class="btn toggle" type="button">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 10l5-5 5 5"/></svg>
          </button>
        </div>
    `;
    shadow.appendChild(root);
    const toggle = root.querySelector('.toggle');
    function syncCollapse() {
      root.classList.toggle('collapsed', collapsed);
      toggle.title = collapsed ? 'Expand Claude usage' : 'Collapse Claude usage';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.setAttribute('aria-expanded', String(!collapsed));
    }
    toggle.addEventListener('click', () => {
      collapsed = !collapsed;
      syncCollapse();
    });
    syncCollapse();

    root.querySelector('.refresh').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const btn = e.currentTarget;
      btn.classList.add('spinning');
      refreshNow(true).finally(() => {
        setTimeout(() => btn.classList.remove('spinning'), 400);
      });
    });

    root.querySelector('.settings').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sendMessage({ type: 'OPEN_OPTIONS' });
    });

    return { host, shadow, root };
  }

  function $shadow() {
    const host = document.getElementById(HOST_ID);
    return host ? host.shadowRoot : null;
  }

  function syncTheme() {
    const shadow = $shadow();
    if (!shadow) return;
    const widget = shadow.querySelector('.widget');
    if (!widget) return;
    if (isDarkTheme()) widget.classList.add('theme-dark');
    else widget.classList.remove('theme-dark');
  }

  function setStatus(shadow, msg, kind = 'info') {
    const el = shadow.querySelector('.status');
    el.textContent = msg || '';
    el.setAttribute('data-kind', kind);
  }

  document.addEventListener('cut-limits', async event => {
    if (typeof event.detail !== 'string' || event.detail.length > 1024) return;
    let packet;
    try { packet = JSON.parse(event.detail); } catch { return; }
    if (typeof packet?.orgId !== 'string') return;
    const reply = await sendMessage({
      type: 'CHAT_LIMITS', orgId: packet.orgId, readings: packet.readings
    });
    const shadow = $shadow();
    if (reply.ok && reply.data && shadow) renderUsage(shadow, reply.data);
  });

  function renderUsage(shadow, data) {
    document.dispatchEvent(new CustomEvent('cut-watch-limits', { detail: !!data.fromChat }));
    updateRow(shadow, 'fiveHour', data.fiveHour, settings);
    updateRow(shadow, 'sevenDay', data.sevenDay, settings);
    updateRow(shadow, 'sevenDayOpus', data.sevenDayOpus, settings);

    const widget = shadow.querySelector('.widget');
    const visible = [];
    for (const row of shadow.querySelectorAll('.row')) {
      const key = row.dataset.key;
      row.hidden = !Tracker.showLimit(key, data, settings);
      if (!row.hidden) visible.push(row.querySelector('.label').textContent + ' ' + row.querySelector('.pct').textContent);
    }
    widget.querySelector('.summary').textContent = visible.join(' · ') || 'Claude usage';
    restartClock(shadow);
    const t = new Date(data.fetchedAt);
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    const status = !visible.length && data.sevenDayOpus?.available
      ? 'Enable Opus in Settings to show this limit.'
      : Tracker.usageStatus(data, `${hh}:${mm}`);
    widget.title = [data.orgName, status].filter(Boolean).join(' · ');
    setStatus(shadow, status, 'info');
  }

  function restartClock(shadow) {
    clearInterval(clockTimer);
    if (document.hidden || settings.refreshSeconds <= 15) return;
    if (!shadow?.querySelector('.reset[title]:not([title=""])')) return;
    clockTimer = setInterval(() => Tracker.tick(shadow), 15000);
  }

  async function refreshNow(force = false) {
    const shadow = $shadow();
    if (!shadow) return;
    setStatus(shadow, force ? 'Refreshing…' : 'Loading…', 'info');
    const resp = await sendMessage({ type: 'GET_USAGE', forceRefresh: force });
    if (shadow !== $shadow()) return;
    if (resp.ok) renderUsage(shadow, resp.data);
    else {
      renderUsage(shadow, { fetchedAt: 0 });
      shadow.querySelector('.widget').title = errorMessage(resp.error);
      setStatus(shadow, errorMessage(resp.error), 'error');
    }
  }

  async function loadSettings() {
    const resp = await sendMessage({ type: 'GET_SETTINGS' });
    if (resp.ok && resp.settings) settings = { ...settings, ...resp.settings };
    restartRefreshTimer();
  }

  function restartRefreshTimer() {
    if (refreshTimer) clearInterval(refreshTimer);
    restartClock($shadow());
    if (document.hidden || !$shadow()) return;
    const secs = Math.max(10, Number(settings.refreshSeconds) || 60);
    refreshTimer = setInterval(() => refreshNow(false), secs * 1000);
  }

  // ───────── mount ────────────────────────────────────────────────────────

  function mountWidget() {
    if (document.getElementById(HOST_ID)) return true;

    const wrapper = findComposerWrapper();
    if (!wrapper || !wrapper.parentElement) return false;

    const { host } = buildShadowRoot();
    wrapper.parentElement.insertBefore(host, wrapper.nextSibling);

    if (!document.hidden) refreshNow(false);
    restartRefreshTimer();
    return true;
  }

  // Streaming responses generate many mutations. Only search for a composer
  // while the host is missing, at most once per 200 ms.
  let mountTimer;
  function ensureMounted() {
    if (document.hidden || document.getElementById(HOST_ID) || mountTimer) return;
    mountTimer = setTimeout(() => {
      mountTimer = null;
      if (!document.hidden && !mountWidget()) restartRefreshTimer();
    }, 200);
  }

  const observer = new MutationObserver(ensureMounted);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  if (typeof window !== 'undefined') window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme);
  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement, {
    attributes: true, attributeFilter: ['class', 'data-theme', 'data-mode']
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    settings = { ...Tracker.defaults, ...changes.settings.newValue };
    restartRefreshTimer();
    if (!document.hidden) refreshNow(false);
  });

  document.addEventListener('visibilitychange', () => {
    restartRefreshTimer();
    if (!document.hidden) {
      ensureMounted();
      refreshNow(false);
    }
  });

  loadSettings().then(ensureMounted);
})();
