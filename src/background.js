// background.js - Claude Usage Tracker service worker
// Uses the session cookie carried by the browser to query claude.ai's internal
// usage endpoint. Response shape (confirmed against current API):
//   { five_hour:       { utilization: <number 0-100>, resets_at: <ISO|null> },
//     seven_day:       { utilization: <number 0-100>, resets_at: <ISO|null> },
//     seven_day_opus:  { utilization: <number 0-100>, resets_at: <ISO|null> },
//     ... }
// Note the fields are `utilization` (not utilization_pct) and `resets_at`.

importScripts('shared.js');
importScripts('insights.js');

async function badge(text = '', color = '#9c5900') {
  if (!chrome.action) return;
  try {
    if (text) await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
  } catch (err) {
    console.warn('Toolbar badge unavailable', err.name);
  }
}

async function observe(data, previous) {
  // Optional features must never prevent a successful usage read.
  try {
    const settings = await getSettings();
    if (settings.badgeAlerts) {
      const keys = Object.keys(Insights.names).filter(k => Tracker.showLimit(k, data, settings));
      const peak = Math.max(...keys.map(k => data[k].pct));
      const reset = previous?.orgId === data.orgId && keys.some(k =>
        previous[k]?.available && previous[k].pct >= settings.warnThreshold &&
        Date.parse(previous[k].resetAt) <= data.fetchedAt &&
        Date.parse(data[k].resetAt) > data.fetchedAt && data[k].pct < previous[k].pct);
      if (peak >= settings.warnThreshold) {
        await badge(Math.floor(peak) + '%', peak >= settings.dangerThreshold ? '#ab3131' : '#955000');
      } else if (reset) await badge('New', '#18714d');
      else await badge();
    }
    if (!settings.historyDays) return;
    const { history } = await chrome.storage.local.get('history');
    const points = Insights.retain(history, data.orgId, settings.historyDays, Date.now());
    await chrome.storage.local.set({ history: {
      orgId: data.orgId, points: Insights.append(points, Insights.sample(data))
    } });
  } catch (err) {
    console.warn('Optional usage insights unavailable', err.name);
  }
}

const ORGS = 'https://claude.ai/api/organizations';
const ORG_TTL = 5 * 60_000;

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...Tracker.defaults, ...settings };
}

function failure(code, retryAfter = 0) {
  return Object.assign(new Error(code), { code, retryAfter });
}

async function fetchJson(url) {
  const signal = AbortSignal.timeout(12000);
  try {
    const res = await fetch(url, { credentials: 'include', signal });
    if (res.status === 401) throw failure('NOT_LOGGED_IN');
    if (!res.ok) {
      const header = res.headers.get('Retry-After');
      const delay = Number.isFinite(Number(header))
        ? Number(header) * 1000 : Date.parse(header) - Date.now();
      throw failure('HTTP_' + res.status, delay > 0 ? delay : 0);
    }
    return await res.json();
  } catch (err) {
    if (err instanceof SyntaxError) throw failure('INVALID_DATA');
    if (err instanceof TypeError || signal.aborted) throw failure('NETWORK');
    throw err;
  }
}

async function listOrgs() {
  const data = await fetchJson(ORGS);
  if (!Array.isArray(data)) throw failure('INVALID_DATA');
  if (!data.length) throw failure('NO_ORGS');
  return data.map(org => {
    if (typeof org?.uuid !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(org.uuid)) {
      throw failure('INVALID_DATA');
    }
    return {
      orgId: org.uuid,
      orgName: typeof org.name === 'string' ? org.name : '',
      chat: Array.isArray(org.capabilities) && org.capabilities.includes('chat')
    };
  });
}

async function discover(pin) {
  const orgs = await listOrgs();
  const org = pin ? orgs.find(o => o.orgId === pin)
    : orgs.find(o => o.chat) || orgs[0];
  if (!org) throw failure('ORG_UNAVAILABLE');
  return { ...org, pin, timestamp: Date.now() };
}

function normalizeBlock(block) {
  const raw = block?.utilization ?? block?.utilization_pct;
  const pct = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
  const reset = block?.resets_at ?? block?.reset_at;
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    return { pct: null, resetAt: null, available: false };
  }
  const resetAt = typeof reset === 'string' && Number.isFinite(Date.parse(reset)) ? reset : null;
  return { pct, resetAt, available: true };
}

async function clearOrgCache() {
  await chrome.storage.local.remove(['orgInfo', 'lastUsage', 'history']);
  await badge();
}

// /usage uses percentages and ISO dates. Chat events use fractions and epoch seconds.
function chatBlock(item) {
  if (!Number.isFinite(item?.fraction) || item.fraction < 0) return normalizeBlock(null);
  const ms = item.reset * 1000;
  const valid = Number.isFinite(item.reset) && ms > 0 && ms < 8640000000000000;
  if (valid && ms <= Date.now()) return normalizeBlock(null);
  return normalizeBlock({
    utilization: Math.min(100, item.fraction * 100),
    resets_at: valid ? new Date(ms).toISOString() : null
  });
}

function freshChat(data) {
  if (!data?.fromChat) return data;
  const result = { ...data };
  for (const key of ['fiveHour', 'sevenDay']) {
    const block = data[key];
    const expiry = Date.parse(block.resetAt) || data.fetchedAt + 30 * 60_000;
    if (expiry <= Date.now()) result[key] = normalizeBlock(null);
  }
  return result;
}

async function acceptLimits(msg) {
  const { lastUsage } = await chrome.storage.local.get('lastUsage');
  if (!lastUsage?.fromChat || lastUsage.orgId !== msg.orgId) return {};
  const fiveHour = chatBlock(msg.readings?.['5h']);
  const sevenDay = chatBlock(msg.readings?.['7d']);
  if (!fiveHour.available && !sevenDay.available) return {};
  const data = { ...lastUsage, fiveHour, sevenDay, fetchedAt: Date.now() };
  await chrome.storage.local.set({ lastUsage: data });
  await observe(data, lastUsage);
  return { data };
}

async function readUsage(force) {
  const { workspaceId: pin, refreshSeconds } = await getSettings();
  const { orgInfo, lastUsage } = await chrome.storage.local.get(['orgInfo', 'lastUsage']);
  const valid = orgInfo && orgInfo.pin === pin && Date.now() - orgInfo.timestamp < ORG_TTL;
  const ttl = Math.min(30, refreshSeconds) * 1000;
  if (!force && valid && lastUsage?.orgId === orgInfo.orgId &&
      Date.now() - (lastUsage.checkedAt ?? lastUsage.fetchedAt) < ttl) return freshChat(lastUsage);

  let org = valid && !force ? orgInfo : await discover(pin);
  const request = () => fetchJson(ORGS + '/' + org.orgId + '/usage');
  let data;
  try {
    data = await request();
  } catch (err) {
    if (!['HTTP_403', 'HTTP_404'].includes(err.code)) throw err;
    await clearOrgCache();
    if (!valid || force || pin) throw err;
    org = await discover(pin);
    if (org.orgId === orgInfo.orgId) throw err;
    data = await request();
  }

  const result = {
    fiveHour: normalizeBlock(data?.five_hour),
    sevenDay: normalizeBlock(data?.seven_day),
    sevenDayOpus: normalizeBlock(data?.seven_day_opus),
    orgName: org.orgName,
    orgId: org.orgId,
    fetchedAt: Date.now()
  };
  if (![result.fiveHour, result.sevenDay, result.sevenDayOpus].some(b => b.available)) {
    const keys = ['five_hour', 'seven_day', 'seven_day_opus'];
    if (!data || !keys.some(key => key in Object(data)) ||
        !keys.every(key => data[key] == null || (typeof data[key] === 'object' &&
          data[key].utilization == null && data[key].utilization_pct == null))) {
      throw failure('INVALID_DATA');
    }
    result.fromChat = true;
    result.checkedAt = Date.now();
    if (lastUsage?.fromChat && lastUsage.orgId === org.orgId) {
      const prior = freshChat(lastUsage);
      result.fiveHour = prior.fiveHour;
      result.sevenDay = prior.sevenDay;
      result.fetchedAt = prior.fetchedAt;
    }
  }
  await chrome.storage.local.set({ orgInfo: org, lastUsage: result });
  if (!result.fromChat) await observe(result, lastUsage);
  else if (!result.fiveHour.available && !result.sevenDay.available) {
    await badge();
    if (lastUsage && lastUsage.orgId !== org.orgId) await chrome.storage.local.remove('history');
  }
  return result;
}

// Persist cooldowns across MV3 service worker restarts. Never sleep inside a request.
async function guarded(task) {
  const { cooldown } = await chrome.storage.local.get('cooldown');
  if (cooldown?.until > Date.now() && (cooldown.code !== 'INVALID_DATA' || cooldown.format === 2)) throw failure(cooldown.code);
  try {
    const result = await task();
    if (cooldown) await chrome.storage.local.remove('cooldown');
    return result;
  } catch (err) {
    if (['NOT_LOGGED_IN', 'NO_ORGS', 'ORG_UNAVAILABLE', 'HTTP_403', 'HTTP_404'].includes(err.code)) {
      await clearOrgCache();
    } else if (['HTTP_429', 'NETWORK', 'INVALID_DATA'].includes(err.code) || /^HTTP_5/.test(err.code)) {
      const delay = Math.min(300000, (cooldown?.delay || 5000) * 2);
      const until = Date.now() + Math.max(delay, err.retryAfter || 0);
      await chrome.storage.local.set({ cooldown: { code: err.code, delay, until, format: 2 } });
    }
    throw err;
  }
}

// Serialize settings/cache changes with reads so an old request cannot repopulate
// a cleared workspace. Concurrent tabs share one pending usage operation.
let tail = Promise.resolve();
let pending;
function enqueue(task) {
  const next = tail.then(task);
  tail = next.catch(() => {});
  return next;
}

function handle(msg) {
  if (msg.type === 'CLEAR_HISTORY') return enqueue(() => chrome.storage.local.remove('history'));
  if (msg.type === 'GET_HISTORY') return enqueue(async () => {
    const { history, lastUsage } = await chrome.storage.local.get(['history', 'lastUsage']);
    if (!lastUsage || msg.orgId !== lastUsage.orgId) return { points: [] };
    const { historyDays } = await getSettings();
    const points = Insights.retain(history, msg.orgId, historyDays, Date.now());
    if (history && history.points.length !== points.length) {
      await chrome.storage.local.set({ history: { orgId: msg.orgId, points } });
    }
    return { points };
  });
  if (msg.type === 'OPEN_OPTIONS') return chrome.runtime.openOptionsPage();
  if (msg.type === 'CHAT_LIMITS') return enqueue(() => acceptLimits(msg));
  if (msg.type === 'GET_SETTINGS') return getSettings().then(settings => ({ settings }));
  if (msg.type === 'GET_USAGE') {
    if (!pending) {
      const job = enqueue(() => guarded(() => readUsage(msg.forceRefresh)))
        .then(data => ({ data }))
        .finally(() => { if (pending === job) pending = null; });
      pending = job;
    }
    return pending;
  }
  if (msg.type === 'LIST_ORGS') return enqueue(() => guarded(listOrgs)).then(orgs => ({ orgs }));
  if (msg.type === 'CLEAR_ORG_CACHE') {
    pending = null;
    return enqueue(clearOrgCache);
  }
  if (msg.type === 'SET_SETTINGS') {
    pending = null;
    return enqueue(async () => {
      const current = await getSettings();
      const settings = { ...current, ...msg.patch };
      if (settings.workspaceId !== current.workspaceId) await clearOrgCache();
      if (!settings.badgeAlerts || settings.warnThreshold !== current.warnThreshold ||
          settings.dangerThreshold !== current.dangerThreshold) await badge();
      if (settings.historyDays !== current.historyDays) {
        const { history } = await chrome.storage.local.get('history');
        if (!settings.historyDays) await chrome.storage.local.remove('history');
        else if (history) {
          history.points = Insights.retain(history, history.orgId, settings.historyDays, Date.now());
          await chrome.storage.local.set({ history });
        }
      }
      await chrome.storage.local.set({ settings });
      return { settings };
    });
  }
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (!msg || sender.id !== chrome.runtime.id) return;
  const task = handle(msg);
  if (!task) return;
  task.then(result => respond({ ok: true, ...result }),
    err => respond({ ok: false, error: err.code || 'UNEXPECTED' }));
  return true;
});
