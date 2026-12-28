// Runs in the page world. Only inspect a copy when the worker needs a fallback.
(() => {
  let enabled = false;
  document.addEventListener('cut-watch-limits', e => { enabled = e.detail === true; });

  function publish(orgId, limit) {
    const readings = {};
    for (const key of ['5h', '7d']) {
      const item = limit?.windows?.[key];
      if (!Number.isFinite(item?.utilization) || item.utilization < 0) continue;
      readings[key] = {
        fraction: item.utilization,
        reset: Number.isFinite(item.resets_at) ? item.resets_at : null
      };
    }
    if (Object.keys(readings).length) {
      document.dispatchEvent(new CustomEvent('cut-limits', {
        detail: JSON.stringify({ orgId, readings })
      }));
    }
  }

  async function inspect(response) {
    if (!enabled || !response.body) return;
    const url = new URL(response.url);
    const route = url.pathname.match(/^\/api\/organizations\/([\w-]+)\/chat_conversations\/[\w-]+\/(?:retry_)?completion\/?$/);
    if (!route || url.origin !== location.origin) return;
    const mime = response.headers.get('content-type') || '';
    const error = !response.ok && mime.includes('application/json');
    if (!error && !mime.includes('text/event-stream')) return;

    const reader = response.clone().body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    let event = '';
    try {
      while (enabled) {
        const { value, done } = await reader.read();
        if (done && error) {
          publish(route[1], JSON.parse(buffer).details?.message_limit);
          return;
        }
        buffer += done ? '\n' : value;
        if (!error) {
          let end;
          while ((end = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, end).trim();
            buffer = buffer.slice(end + 1);
            if (!line) event = '';
            if (line.startsWith('event:')) event = line.slice(6).trim();
            if (event === 'message_limit' && line.startsWith('data:') && line.length < 65536) {
              const packet = JSON.parse(line.slice(5));
              publish(route[1], packet.message_limit);
            }
          }
        }
        if (done || buffer.length > 65536) return;
      }
    } finally {
      reader.cancel().catch(() => {});
    }
  }

  const original = window.fetch;
  window.fetch = function (...args) {
    const request = Reflect.apply(original, this, args);
    if (enabled) request.then(inspect).catch(() => {});
    return request;
  };
})();
