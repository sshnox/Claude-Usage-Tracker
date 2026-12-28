// Classic scripts work in the MV3 worker, content script and extension pages.
const Tracker = (() => {
  const defaults = {
    refreshSeconds: 60,
    warnThreshold: 70,
    dangerThreshold: 90,
    showOpus: true,
    historyDays: 0,
    badgeAlerts: false,
    warnColor: '',
    dangerColor: '',
    position: 'below-composer',
    workspaceId: ''
  };

  function fmtReset(iso) {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (!t || isNaN(t)) return '';
    const diffMs = t - Date.now();
    if (diffMs <= 0) return 'resetting';
    const mins = Math.ceil(diffMs / 60000);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rm = mins % 60;
    if (hrs < 24) return rm ? `${hrs}h ${rm}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const rh = hrs % 24;
    return rh ? `${days}d ${rh}h` : `${days}d`;
  }

  function showLimit(key, data, settings) {
    return !!data[key]?.available && (key !== 'sevenDayOpus' || (settings.showOpus && !data.fromChat));
  }

  const deadlines = new WeakMap();
  function tick(root) {
    for (const el of root.querySelectorAll('.reset[title]')) {
      const value = fmtReset(deadlines.get(el));
      if (value !== el.textContent) el.textContent = value;
    }
  }

  function levelForPct(pct, settings) {
    if (pct == null) return 'unknown';
    if (pct >= settings.dangerThreshold) return 'danger';
    if (pct >= settings.warnThreshold) return 'warn';
    return 'ok';
  }

  function updateRow(shadow, key, info, settings) {
    const row = shadow.querySelector(`.row[data-key="${key}"]`);
    if (!row) return;

    const pct = info && info.available ? Math.max(0, Math.min(100, info.pct)) : null;
    const fill = row.querySelector('.fill');
    const pctEl = row.querySelector('.pct');
    const resetEl = row.querySelector('.reset');
    const sep = row.querySelector('.sep');

    const level = levelForPct(pct, settings);
    const color = settings[level + 'Color'];
    fill.style.backgroundColor = /^#[0-9a-f]{6}$/i.test(color) ? color : '';
    const deadline = pct == null ? null : info.resetAt;
    deadlines.set(resetEl, deadline);
    resetEl.title = deadline ? 'Resets ' + new Date(deadline).toLocaleString() : '';
    if (pct == null) {
      fill.style.width = '0%';
      row.setAttribute('data-level', 'unknown');
      pctEl.textContent = '—';
      resetEl.textContent = '';
      if (sep) sep.textContent = '';
      return;
    }
    const display = pct < 1 && pct > 0 ? '<1' : Math.round(pct);
    fill.style.width = (pct > 0 && pct < 1 ? 2 : pct) + '%';
    row.setAttribute('data-level', level);
    pctEl.textContent = display + '%';
    const resetText = fmtReset(info.resetAt);
    resetEl.textContent = resetText;
    if (sep) sep.textContent = resetText ? ' · ' : '';
  }

  function sendMessage(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(resp || { ok: false, error: 'No response' });
        });
      } catch (e) {
        resolve({ ok: false, error: String(e && e.message || e) });
      }
    });
  }

  function errorMessage(code) {
    switch (code) {
      case 'NOT_LOGGED_IN': return 'Sign in to Claude and refresh.';
      case 'NO_ORGS': return 'No workspace found.';
      case 'ORG_UNAVAILABLE': return 'Choose another workspace in Settings.';
      case 'HTTP_403': return 'Access denied. Check your session and workspace.';
      case 'HTTP_404': return 'Usage unavailable. Check your workspace.';
      case 'HTTP_429': return 'Rate limited. Please try again later.';
      case 'NETWORK': return 'Connection failed. Check your network.';
      case 'INVALID_DATA': return 'Claude returned unrecognized usage data.';
      default: return 'Usage unavailable. Try refreshing the page.';
    }
  }

  function usageStatus(data, time) {
    if (!data.fromChat) return 'Updated ' + time;
    if (!data.fiveHour.available && !data.sevenDay.available) {
      return 'Send a message in Claude to check usage after the reply.';
    }
    return 'Last chat reading ' + time;
  }

  return { tick, showLimit, usageStatus, defaults, updateRow, sendMessage, errorMessage };
})();
