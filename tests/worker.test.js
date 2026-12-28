const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = name => fs.readFileSync('src/' + name + '.js', 'utf8');
const orgs = [{ uuid: 'a', name: 'Personal' }, { uuid: 'b', name: 'Team' }];
const usage = { five_hour: { utilization: 0 }, seven_day: { utilization_pct: '42' } };

function worker(responses, state = {}, action) {
  const calls = [];
  let listener;
  const chrome = {
    action,
    runtime: { id: 'test', onMessage: { addListener(fn) { listener = fn; } } },
    storage: { local: {
      async get(keys) {
        return Object.fromEntries([keys].flat().map(k => [k, state[k]]));
      },
      async set(values) { Object.assign(state, values); },
      async remove(keys) { for (const key of [keys].flat()) delete state[key]; }
    } }
  };
  const ctx = vm.createContext({
    chrome, AbortSignal, SyntaxError, TypeError,
    importScripts: file => vm.runInContext(fs.readFileSync('src/' + file, 'utf8'), ctx),
    async fetch(url) {
      calls.push(url);
      assert.ok(responses.length, 'Unexpected fetch ' + url);
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return next instanceof Response ? next : Response.json(next);
    }
  });
  vm.runInContext(source('background'), ctx);
  function send(type = 'GET_USAGE', fields = {}) {
    return new Promise(resolve => {
      assert.equal(listener({ type, ...fields }, { id: 'test' }, resolve), true);
    });
  }
  return { send, state, calls };
}

test('tabs share a fetch and the cache honors a 10s interval', async () => {
  const { send, calls, state } = worker([orgs, usage, usage], { settings: { refreshSeconds: 10 } });
  const results = await Promise.all(Array.from({ length: 10 }, () => send()));
  assert.ok(results.every(r => r.data.fiveHour.pct === 0 && r.data.sevenDay.pct === 42));
  assert.equal(results[0].data.sevenDayOpus.available, false);
  await send();
  assert.equal(calls.length, 2);
  state.lastUsage.fetchedAt -= 11000;
  await send();
  assert.equal(calls.length, 3);
});

test('upgrade ignores unscoped usage and preserves settings including zero', async () => {
  const { send } = worker([orgs, usage], {
    settings: { showOpus: false, warnThreshold: 0 },
    orgInfo: { orgId: 'old', timestamp: Date.now() },
    lastUsage: { orgName: 'old', fetchedAt: Date.now() }
  });
  assert.equal((await send()).data.orgName, 'Personal');
  const { settings } = await send('SET_SETTINGS', { patch: { refreshSeconds: 30 } });
  assert.equal(settings.warnThreshold, 0);
  assert.equal(settings.showOpus, false);
});

test('workspace change during fetch invalidates pending data', async () => {
  const { send, state } = worker([orgs, usage, orgs, usage]);
  const first = send();
  const switchOrg = send('SET_SETTINGS', { patch: { workspaceId: 'b' } });
  const second = send();
  await Promise.all([first, switchOrg]);
  assert.equal((await second).data.orgName, 'Team');
  await send('CLEAR_ORG_CACHE');
  assert.equal(state.lastUsage, undefined);
  assert.equal(state.settings.workspaceId, 'b');
});

test('lost pinned workspace never silently falls back', async () => {
  const { send, calls } = worker([orgs], { settings: { workspaceId: 'missing' } });
  assert.equal((await send()).error, 'ORG_UNAVAILABLE');
  assert.equal(calls.length, 1);
});

test('stale org retry uses the new name and ID', async () => {
  const { send, state } = worker([orgs, usage, new Response(null, { status: 404 }), [orgs[1]], usage]);
  await send();
  delete state.lastUsage;
  const { data } = await send();
  assert.equal(data.orgName, 'Team');
  assert.equal(data.orgId, 'b');
});

test('401 clears both caches', async () => {
  const { send, state } = worker([orgs, usage, new Response(null, { status: 401 })]);
  await send();
  assert.equal((await send('GET_USAGE', { forceRefresh: true })).error, 'NOT_LOGGED_IN');
  assert.equal(state.orgInfo, undefined);
  assert.equal(state.lastUsage, undefined);
});

test('429 respects Retry-After across worker restarts and manual refresh', async () => {
  const { send, calls, state } = worker([orgs, new Response(null, {
    status: 429, headers: { 'Retry-After': '90' }
  })]);
  const start = Date.now();
  assert.equal((await send()).error, 'HTTP_429');
  assert.equal(calls.length, 2);
  assert.ok(state.cooldown.until >= start + 90000);
  const restarted = worker([], state);
  assert.equal((await restarted.send('GET_USAGE', { forceRefresh: true })).error, 'HTTP_429');
  assert.equal(restarted.calls.length, 0);
});

for (const [label, response, code] of [
  ['offline', new TypeError('offline'), 'NETWORK'],
  ['server failure', new Response(null, { status: 503 }), 'HTTP_503'],
  ['invalid JSON', new Response('<html>'), 'INVALID_DATA'],
  ['schema change', { five_hour: { utilization: false } }, 'INVALID_DATA']
]) {
  test(label + ' backs off and recovers', async () => {
    const { send, state, calls } = worker([orgs, response, orgs, usage]);
    assert.equal((await send()).error, code);
    assert.equal((await send()).error, code);
    assert.equal(calls.length, 2);
    state.cooldown.until = 0;
    assert.equal((await send()).ok, true);
    assert.equal(state.cooldown, undefined);
  });
}

test('popup shows real zero, honors thresholds and clears stale data on logout', async () => {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      style: {}, replaceChildren() {},
      addEventListener(name, fn) { this[name] = fn; },
      setAttribute(name, value) { this[name] = value; },
      querySelector(selector) { return element(id + selector); },
      classList: { add() {}, remove() {} }
    });
    return elements.get(id);
  }
  const responses = [
    { ok: true, settings: { showOpus: false, warnThreshold: 40 } },
    { ok: true, data: {
      fiveHour: { available: true, pct: 0 },
      sevenDay: { available: true, pct: 42 },
      orgName: 'Team', fetchedAt: Date.now()
    } },
    { ok: false, error: 'NOT_LOGGED_IN' }
  ];
  const ctx = vm.createContext({
    document: { querySelector: element, getElementById: element },
    chrome: { runtime: { sendMessage(msg, callback) { callback(responses.shift()); } } },
    window: { setInterval() {} }, setTimeout: fn => fn()
  });
  vm.runInContext(source('shared'), ctx);
  await vm.runInContext(source('popup'), ctx);
  const row = element('.row[data-key="fiveHour"]');
  assert.equal(row.querySelector('.fill').style.width, '0%');
  assert.equal(row.querySelector('.pct').textContent, '0%');
  assert.equal(element('.row[data-key="sevenDay"]')['data-level'], 'warn');
  assert.equal(element('.row[data-key="sevenDayOpus"]').style.display, 'none');
  const event = { currentTarget: element('refreshBtn') };
  event.currentTarget.click(event);
  event.currentTarget = null;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('org').textContent, '');
  assert.equal(row.querySelector('.pct').textContent, '—');
  assert.match(element('status').textContent, /Sign in/);
});

test('hidden chat tabs stop polling and resume once when visible', async () => {
  const listeners = {};
  const timers = new Map();
  const host = { shadowRoot: { querySelector: () => null } };
  let reads = 0;
  const document = {
    hidden: false, getElementById: () => host,
    addEventListener(name, fn) { listeners[name] = fn; }
  };
  const ctx = vm.createContext({
    document, MutationObserver: class { observe() {} },
    setInterval(fn, ms) { timers.set(fn, ms); return fn; },
    clearInterval(fn) { timers.delete(fn); },
    chrome: {
      storage: { onChanged: { addListener() {} } },
      runtime: { sendMessage(msg, callback) {
        if (msg.type === 'GET_SETTINGS') callback({ ok: true, settings: {} });
        else reads++;
      } }
    }
  });
  vm.runInContext(source('shared'), ctx);
  vm.runInContext(source('content'), ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 1);
  document.hidden = true;
  listeners.visibilitychange();
  assert.equal(timers.size, 0);
  host.shadowRoot.querySelector = () => ({ setAttribute() {} });
  host.shadowRoot.querySelectorAll = () => [];
  document.hidden = false;
  listeners.visibilitychange();
  assert.deepEqual([...timers.values()].sort(), [15000, 60000]);
  for (const [run, ms] of timers) if (ms === 15000) run();
  assert.equal(reads, 1);
  document.hidden = true;
  listeners.visibilitychange();
  assert.equal(timers.size, 0);
});

const empty = { five_hour: null, seven_day: null, seven_day_opus: null };
test('empty Free response waits for a matching workspace and retains chat readings on refresh', async () => {
  const { send, state } = worker([orgs, empty, orgs, empty]);
  assert.equal((await send()).data.fromChat, true);
  const readings = { '5h': { fraction: 0.74 }, '7d': { fraction: 1.01 } };
  await send('CHAT_LIMITS', { orgId: 'b', readings });
  assert.equal(state.lastUsage.fiveHour.available, false);
  await send('CHAT_LIMITS', { orgId: 'a', readings });
  const { data } = await send('GET_USAGE', { forceRefresh: true });
  assert.equal(data.fiveHour.pct, 74);
  assert.equal(data.sevenDay.pct, 100);
  state.lastUsage.fiveHour.resetAt = new Date(1).toISOString();
  assert.equal((await send()).data.fiveHour.available, false);
});

test('chat events cannot replace regular plan readings', async () => {
  const { send, state } = worker([orgs, usage]);
  await send();
  await send('CHAT_LIMITS', { orgId: 'a', readings: { '5h': { fraction: 1 } } });
  assert.equal(state.lastUsage.fiveHour.pct, 0);
});

test('split stream forwards only limit metrics and leaves original reply readable', async () => {
  const document = new EventTarget();
  const raw = 'event: content_block_delta\ndata: {"text":"private"}\n\nevent: message_limit\r\ndata: ' +
    JSON.stringify({ message_limit: { windows: { '5h': { utilization: 0.37, resets_at: 1900000000 } } } }) + '\n\n';
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const char of raw) controller.enqueue(new TextEncoder().encode(char));
      controller.close();
    }
  }), { headers: { 'content-type': 'text/event-stream' } });
  const origin = 'https://claude.ai';
  Object.defineProperty(response, 'url', { value: origin + '/api/organizations/a/chat_conversations/id/completion' });
  const original = Promise.resolve(response);
  const window = { fetch: () => original };
  vm.runInNewContext(source('limits'), { window, document, location: { origin }, URL, CustomEvent, TextDecoderStream });
  document.dispatchEvent(new CustomEvent('cut-watch-limits', { detail: true }));
  const packet = new Promise(resolve => document.addEventListener('cut-limits', e => resolve(JSON.parse(e.detail))));
  assert.equal(window.fetch(), original);
  assert.equal(await (await original).text(), raw);
  assert.deepEqual(await packet, { orgId: 'a', readings: { '5h': { fraction: 0.37, reset: 1900000000 } } });
});

test('slim bars only show reported limits enabled by the user', () => {
  const tracker = vm.runInNewContext(source('shared') + '\nTracker');
  const data = { fiveHour: { available: true }, sevenDayOpus: { available: true } };
  assert.equal(tracker.showLimit('fiveHour', data, tracker.defaults), true);
  assert.equal(tracker.showLimit('sevenDay', data, tracker.defaults), false);
  assert.equal(tracker.showLimit('sevenDayOpus', data, tracker.defaults), true);
  assert.equal(tracker.showLimit('sevenDayOpus', data, { showOpus: false }), false);
  assert.equal(tracker.showLimit('sevenDayOpus', { ...data, fromChat: true }, tracker.defaults), false);
});

test('compact time and color updates do not need a usage request', () => {
  let now = 1800000000000;
  class Clock extends Date { static now() { return now; } }
  const tracker = vm.runInNewContext(source('shared') + '\nTracker', { Date: Clock });
  const nodes = { '.fill': { style: {} }, '.pct': {}, '.reset': {} };
  const row = { querySelector: key => nodes[key], setAttribute() {} };
  const root = { querySelector: () => row, querySelectorAll: () => [nodes['.reset']] };
  const resetAt = new Date(now + 138 * 60000).toISOString();
  tracker.updateRow(root, 'fiveHour', { available: true, pct: 76, resetAt },
    { ...tracker.defaults, warnColor: '#ffbb44' });
  assert.equal(nodes['.fill'].style.backgroundColor, '#ffbb44');
  assert.equal(nodes['.reset'].textContent, '2h 18m');
  assert.match(nodes['.reset'].title, /^Resets /);
  now += 137 * 60000 + 55000;
  tracker.tick(root);
  assert.equal(nodes['.reset'].textContent, '1m');
  now += 5000;
  tracker.tick(root);
  assert.equal(nodes['.reset'].textContent, 'resetting');
});

test('history is opt-in, bounded by workspace and removable', async () => {
  const { send, state } = worker([orgs, usage, orgs, usage]);
  await send();
  assert.equal(state.history, undefined);
  await send('SET_SETTINGS', { patch: { historyDays: 7 } });
  await send('GET_USAGE', { forceRefresh: true });
  assert.equal(state.history.points.length, 1);
  assert.equal((await send('GET_HISTORY', { orgId: 'b' })).points.length, 0);
  assert.equal((await send('GET_HISTORY', { orgId: 'a' })).points.length, 1);
  await send('CLEAR_HISTORY');
  assert.equal(state.history, undefined);
  assert.equal(state.lastUsage.orgId, 'a');
});

test('Free plan stores real chat observations only and turning off deletes them', async () => {
  const { send, state } = worker([orgs, empty], { settings: { historyDays: 1 } });
  await send();
  assert.equal(state.history, undefined);
  await send('CHAT_LIMITS', { orgId: 'a', readings: { '5h': { fraction: 0.5 } } });
  assert.equal(state.history.points[0].fiveHour.pct, 50);
  await send('SET_SETTINGS', { patch: { historyDays: 0 } });
  assert.equal(state.history, undefined);
});

test('forecast needs a current, uninterrupted window and enough elapsed time', () => {
  const api = vm.runInNewContext(source('insights') + '\nInsights');
  const now = Date.now();
  const points = [40, 50, 60].map((pct, i) => ({
    time: now - (2 - i) * 900000, fiveHour: { pct, reset: now + 7200000 }
  }));
  assert.match(api.outlook(points, 'fiveHour', now), /40.0 pts\/hr · Estimated limit in 1.0h/);
  assert.equal(api.outlook(points.slice(1), 'fiveHour', now), '');
  assert.equal(api.outlook(points, 'fiveHour', now + 1900000), '');
  points[0].fiveHour.reset -= 3600000;
  assert.equal(api.outlook(points, 'fiveHour', now), '');
  assert.equal(api.pace({ sevenDay: { available: true, pct: 60, resetAt: new Date(now + 84 * 3600000).toISOString() } }, now),
    '60% used · 50% of week elapsed');
});

test('retention drops old points and coalesces frequent refreshes', () => {
  const api = vm.runInNewContext(source('insights') + '\nInsights');
  const now = 1800000000000;
  const history = { orgId: 'a', points: [{ time: now - 86400001 }, { time: now, fiveHour: {} }] };
  const points = api.retain(history, 'a', 1, now);
  assert.equal(points.length, 1);
  assert.equal(api.append(points, { time: now + 100, fiveHour: {} }).length, 1);
  assert.equal(api.retain(history, 'b', 1, now).length, 0);
});

test('badge signals warning, danger, reset and opt-out without extra requests', async () => {
  const badges = [];
  const colors = [];
  const action = {
    setBadgeText({ text }) { badges.push(text); },
    setBadgeBackgroundColor({ color }) { colors.push(color); }
  };
  const reading = (pct, delta) => ({
    five_hour: { utilization: pct, resets_at: new Date(Date.now() + delta).toISOString() }
  });
  const { send, calls } = worker([orgs, reading(75, 1000), orgs, reading(92, -1), orgs, reading(4, 500000)],
    { settings: { badgeAlerts: true } }, action);
  for (let i = 0; i < 3; i++) await send('GET_USAGE', { forceRefresh: true });
  await send('SET_SETTINGS', { patch: { badgeAlerts: false } });
  assert.deepEqual(badges, ['75%', '92%', 'New', '']);
  assert.equal(new Set(colors).size, 3);
  assert.equal(calls.length, 6);
});
