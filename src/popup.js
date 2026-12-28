// popup.js

const { sendMessage, errorMessage, updateRow } = Tracker;
let settings = { ...Tracker.defaults };

function setStatus(msg, kind = 'info') {
  const el = document.getElementById('status');
  el.textContent = msg || '';
  el.setAttribute('data-kind', kind);
}

function renderUsage(data) {
  updateRow(document, 'fiveHour', data.fiveHour, settings);
  updateRow(document, 'sevenDay', data.sevenDay, settings);
  updateRow(document, 'sevenDayOpus', data.sevenDayOpus, settings);

  for (const key of ['fiveHour', 'sevenDay', 'sevenDayOpus']) {
    const row = document.querySelector(`.row[data-key="${key}"]`);
    row.style.display = Tracker.showLimit(key, data, settings) ? '' : 'none';
  }

  const orgEl = document.getElementById('org');
  if (data.orgName && data.orgName.trim()) {
    orgEl.textContent = data.orgName;
    orgEl.title = data.orgName;
  } else {
    orgEl.textContent = orgEl.title = '';
  }

  const t = new Date(data.fetchedAt);
  const hh = String(t.getHours()).padStart(2, '0');
  const mm = String(t.getMinutes()).padStart(2, '0');
  setStatus(Tracker.usageStatus(data, `${hh}:${mm}`), 'info');
}

async function refresh(force = false) {
  setStatus(force ? 'Refreshing…' : 'Loading…', 'info');
  const resp = await sendMessage({ type: 'GET_USAGE', forceRefresh: force });
  if (resp.ok) renderUsage(resp.data);
  else {
    renderUsage({ fetchedAt: 0 });
    setStatus(errorMessage(resp.error), 'error');
  }
}

async function loadSettings() {
  const resp = await sendMessage({ type: 'GET_SETTINGS' });
  if (resp.ok && resp.settings) settings = { ...settings, ...resp.settings };
}

document.getElementById('refreshBtn').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  btn.classList.add('spinning');
  refresh(true).finally(() => {
    setTimeout(() => btn.classList.remove('spinning'), 400);
  });
});

document.getElementById('settingsBtn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage?.();
  window.close();
});

(async () => {
  await loadSettings();
  await refresh(false);
  window.setInterval(() => Tracker.tick(document), 15000);
})();
