// popup.js

const { sendMessage, errorMessage, updateRow } = Tracker;
let settings = { ...Tracker.defaults };

function setStatus(msg, kind = 'info') {
  const el = document.getElementById('status');
  el.textContent = msg || '';
  el.setAttribute('data-kind', kind);
}

function renderUsage(data) {
  renderInsights(data);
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

let insightRequest = 0;
async function renderInsights(data) {
  const request = ++insightRequest;
  const panel = document.getElementById('insights');
  panel.hidden = true;
  panel.replaceChildren();
  if (!data.orgId) return;
  const now = Date.now();
  function line(label, text) {
    const row = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = label;
    row.append(title, document.createTextNode(text));
    panel.append(row);
    panel.hidden = false;
  }
  const pace = Insights.pace(data, now);
  if (pace) line('Weekly pace', pace);
  if (!settings.historyDays) return;
  const result = await sendMessage({ type: 'GET_HISTORY', orgId: data.orgId });
  if (request !== insightRequest || !result.ok) return;
  const keys = Object.keys(Insights.names).filter(key => Tracker.showLimit(key, data, settings));
  if (!keys.length) return;
  const points = result.points;
  if (points.at(-1)?.time === data.fetchedAt) {
    for (const key of keys) {
      const forecast = Insights.outlook(points, key, now);
      if (forecast) line(Insights.names[key], forecast);
    }
  }
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Local history · ' + points.length + ' readings';
  details.append(summary);
  if (!points.length) details.append('Waiting for your next reading.');
  const list = document.createElement('div');
  list.className = 'readings';
  details.append(list);
  const format = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const more = document.createElement('button');
  more.textContent = 'Show older readings';
  let index = points.length;
  function page() {
    const stop = Math.max(0, index - 20);
    while (index > stop) {
      const point = points[--index];
      const row = document.createElement('div');
      const values = keys.filter(k => point[k]).map(k => Insights.names[k] + ' ' + Math.round(point[k].pct) + '%');
      row.textContent = format.format(point.time) + ' · ' + values.join(' · ');
      list.append(row);
    }
    more.hidden = index === 0;
  }
  page();
  more.onclick = page;
  details.append(more);
  panel.append(details);
  panel.hidden = false;
}
