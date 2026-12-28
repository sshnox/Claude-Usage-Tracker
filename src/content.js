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

@media (prefers-color-scheme: dark) {
  .widget {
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

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.titleblock { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.title { font-weight: 500; font-size: 12px; color: var(--text); margin: 0; }
.org {
  font-size: 11px;
  color: var(--muted);
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin: 0;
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

/* v2.1 — ultra-compact: label · pct · reset on one line, thin bar beneath */
.bars {
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 16px;
}
.row {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.row-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  white-space: nowrap;
  min-width: 0;
}
.label {
  font-weight: 500;
  color: var(--muted-2);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.pct {
  color: var(--text);
  font-weight: 600;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}
.meta {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  flex-shrink: 0;
}
.meta:empty { display: none; }
.meta .sep { color: var(--muted); }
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
.row[data-level="warn"] .pct    { color: var(--amber); }
.row[data-level="danger"] .pct  { color: var(--red); }

@media (max-width: 560px) {
  .bars { flex-wrap: wrap; gap: 10px 16px; }
  .row { flex: 1 1 calc(50% - 8px); }
}

.status {
  margin-top: 8px;
  font-size: 10px;
  color: var(--muted);
  min-height: 12px;
}
.status[data-kind="error"] { color: var(--red); }
`;

  let refreshTimer = null;
  const { sendMessage, errorMessage, updateRow } = Tracker;
  let settings = { ...Tracker.defaults };

  function isDarkTheme() {
    const html = document.documentElement;
    if (html.classList.contains('dark')) return true;
    if (html.getAttribute('data-theme') === 'dark') return true;
    if (html.getAttribute('data-mode') === 'dark') return true;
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
      <div class="header">
        <div class="titleblock">
          <span class="title">Claude usage</span>
          <span class="org" title=""></span>
        </div>
        <div class="actions">
          <button class="btn settings" title="Settings" aria-label="Settings" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
          <button class="btn refresh" title="Refresh" aria-label="Refresh" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
          </button>
        </div>
      </div>
      <div class="bars">
        <div class="row" data-key="fiveHour">
          <div class="row-head">
            <span class="label">5-hour</span>
            <span class="pct">—</span>
            <span class="meta"><span class="sep"></span><span class="reset"></span></span>
          </div>
          <div class="track"><div class="fill"></div></div>
        </div>
        <div class="row" data-key="sevenDay">
          <div class="row-head">
            <span class="label">Weekly</span>
            <span class="pct">—</span>
            <span class="meta"><span class="sep"></span><span class="reset"></span></span>
          </div>
          <div class="track"><div class="fill"></div></div>
        </div>
        <div class="row" data-key="sevenDayOpus">
          <div class="row-head">
            <span class="label">Weekly · Opus</span>
            <span class="pct">—</span>
            <span class="meta"><span class="sep"></span><span class="reset"></span></span>
          </div>
          <div class="track"><div class="fill"></div></div>
        </div>
      </div>
      <div class="status" aria-live="polite"></div>
    `;
    shadow.appendChild(root);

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
      try { chrome.runtime.openOptionsPage?.(); } catch (_) { /* ignore */ }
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

    const opusRow = shadow.querySelector('.row[data-key="sevenDayOpus"]');
    if (opusRow) opusRow.style.display = settings.showOpus && !data.fromChat ? '' : 'none';

    const orgEl = shadow.querySelector('.org');
    if (data.orgName && data.orgName.trim()) {
      orgEl.textContent = data.orgName;
      orgEl.title = data.orgName;
      orgEl.style.display = '';
    } else {
      orgEl.textContent = orgEl.title = '';
      orgEl.style.display = 'none';
    }

    const t = new Date(data.fetchedAt);
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    setStatus(shadow, Tracker.usageStatus(data, `${hh}:${mm}`), 'info');
  }

  async function refreshNow(force = false) {
    const shadow = $shadow();
    if (!shadow) return;
    setStatus(shadow, force ? 'Refreshing…' : 'Loading…', 'info');
    const resp = await sendMessage({ type: 'GET_USAGE', forceRefresh: force });
    if (resp.ok) renderUsage(shadow, resp.data);
    else {
      renderUsage(shadow, { fetchedAt: 0 });
      setStatus(shadow, errorMessage(resp.error), 'error');
    }
  }

  async function loadSettings() {
    const resp = await sendMessage({ type: 'GET_SETTINGS' });
    if (resp.ok && resp.settings) settings = { ...settings, ...resp.settings };
    const shadow = $shadow();
    if (shadow) {
      const opusRow = shadow.querySelector('.row[data-key="sevenDayOpus"]');
      if (opusRow) opusRow.style.display = settings.showOpus ? '' : 'none';
    }
    restartRefreshTimer();
  }

  function restartRefreshTimer() {
    if (refreshTimer) clearInterval(refreshTimer);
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
      if (!document.hidden && !mountWidget()) clearInterval(refreshTimer);
    }, 200);
  }

  const observer = new MutationObserver(ensureMounted);
  observer.observe(document.documentElement, { childList: true, subtree: true });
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
