const { defaults: defaultSettings, sendMessage, errorMessage } = Tracker;
const $ = (id) => document.getElementById(id);

async function loadSettings() {
  const resp = await sendMessage({ type: 'GET_SETTINGS' });
  const s = (resp.ok && resp.settings) ? resp.settings : defaultSettings;
  $('refreshSeconds').value = s.refreshSeconds;
  $('warnThreshold').value = s.warnThreshold;
  $('dangerThreshold').value = s.dangerThreshold;
  $('showOpus').checked = !!s.showOpus;
  for (const key of ['warnColor', 'dangerColor']) {
    if (s[key]) $(key).value = s[key];
    $(key).addEventListener('change', () => savePreference({ [key]: $(key).value }));
  }
  $('resetColors').addEventListener('click', () => {
    $('warnColor').value = $('warnColor').defaultValue;
    $('dangerColor').value = $('dangerColor').defaultValue;
    savePreference({ warnColor: '', dangerColor: '' });
  });
  $('historyDays').value = String(s.historyDays);
  $('badgeAlerts').checked = s.badgeAlerts;
  $('historyDays').onchange = () => savePreference({ historyDays: Number($('historyDays').value) });
  $('badgeAlerts').onchange = () => savePreference({ badgeAlerts: $('badgeAlerts').checked });
  $('clearHistory').onclick = async () => {
    const reply = await sendMessage({ type: 'CLEAR_HISTORY' });
    $('historyStatus').textContent = reply.ok ? 'History cleared.' : 'Could not clear history.';
  };
  const select = $('workspace');
  select.add(new Option('Automatic', ''));
  const result = await sendMessage({ type: 'LIST_ORGS' });
  for (const org of result.orgs || []) {
    select.add(new Option(org.orgName || org.orgId, org.orgId));
  }
  if (s.workspaceId && !result.orgs?.some(o => o.orgId === s.workspaceId)) {
    select.add(new Option('Saved workspace (unavailable)', s.workspaceId));
  }
  select.value = s.workspaceId || '';
  select.disabled = false;
  $('workspaceHint').textContent = result.ok
    ? 'Automatic uses the first chat workspace. Your selection applies across tabs.'
    : errorMessage(result.error);
  select.addEventListener('change', async () => {
    select.disabled = true;
    const saved = await sendMessage({ type: 'SET_SETTINGS', patch: { workspaceId: select.value } });
    if (saved.ok) showSaved();
    else $('workspaceHint').textContent = 'Could not save. Reopen settings to retry.';
    select.disabled = false;
  });
}

async function savePreference(patch) {
  const saved = await sendMessage({ type: 'SET_SETTINGS', patch });
  if (saved.ok) showSaved();
}

function showSaved() {
  const el = $('saved');
  el.classList.add('show');
  clearTimeout(showSaved._t);
  showSaved._t = setTimeout(() => el.classList.remove('show'), 1100);
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const refreshSeconds = Math.max(10, Math.min(600, Number($('refreshSeconds').value) || 60));
    const warnThreshold = Math.max(0, Math.min(100, Number($('warnThreshold').value || 70)));
    const dangerThreshold = Math.max(0, Math.min(100, Number($('dangerThreshold').value || 90)));
    const showOpus = $('showOpus').checked;

    // Keep danger >= warn
    const dangerAdj = Math.max(warnThreshold, dangerThreshold);

    // Reflect clamped values back to UI
    $('refreshSeconds').value = refreshSeconds;
    $('warnThreshold').value = warnThreshold;
    $('dangerThreshold').value = dangerAdj;

    const saved = await sendMessage({
      type: 'SET_SETTINGS',
      patch: { refreshSeconds, warnThreshold, dangerThreshold: dangerAdj, showOpus }
    });
    if (saved.ok) showSaved();
  }, 350);
}

['refreshSeconds', 'warnThreshold', 'dangerThreshold'].forEach(id => {
  $(id).addEventListener('input', scheduleSave);
  $(id).addEventListener('change', scheduleSave);
});
$('showOpus').addEventListener('change', scheduleSave);

$('clearOrgBtn').addEventListener('click', async () => {
  const btn = $('clearOrgBtn');
  btn.disabled = true;
  const status = $('clearStatus');
  status.textContent = '';
  const resp = await sendMessage({ type: 'CLEAR_ORG_CACHE' });
  status.textContent = resp.ok ? 'Cleared. Next fetch will re-detect.' : 'Failed.';
  setTimeout(() => { status.textContent = ''; btn.disabled = false; }, 2500);
});

loadSettings();
