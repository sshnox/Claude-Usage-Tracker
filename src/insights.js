// All rates are in percentage points, never token counts.
const Insights = (() => {
  const hour = 3600000;
  const names = { fiveHour: '5-hour', sevenDay: 'Weekly', sevenDayOpus: 'Opus' };

  function sample(data) {
    const point = { time: data.fetchedAt };
    for (const key of Object.keys(names)) {
      const block = data[key];
      if (block?.available) point[key] = { pct: block.pct, reset: Date.parse(block.resetAt) || null };
    }
    return point;
  }

  function retain(saved, orgId, days, now) {
    if (![1, 7, 30].includes(days) || saved?.orgId !== orgId) return [];
    return saved.points.filter(p => p.time >= now - days * 24 * hour && p.time <= now);
  }

  function append(points, current) {
    if (Object.keys(current).length === 1) return points;
    const prev = points.at(-1);
    if (prev && current.time <= prev.time) return points;
    // Keep the latest observation within each five-minute bucket.
    if (prev && Math.floor(prev.time / 300000) === Math.floor(current.time / 300000)) points.pop();
    points.push(current);
    return points.slice(-8640);
  }

  function outlook(points, key, now) {
    const latest = points.at(-1);
    const end = latest?.[key];
    if (!end || end.reset <= now || now - latest.time > hour / 2 || end.pct >= 100) return '';
    const span = key === 'fiveHour' ? 2 : 24;
    let first = latest;
    let count = 1;
    for (let i = points.length - 2; i >= 0; i--) {
      const p = points[i];
      if (latest.time - p.time > span * hour || p[key]?.reset !== end.reset ||
          p[key].pct > first[key].pct || first.time - p.time > span * hour / 2) break;
      first = p;
      count++;
    }
    const hours = (latest.time - first.time) / hour;
    const gain = end.pct - first[key].pct;
    if (count < 3 || hours < (span === 2 ? 0.5 : 2) || gain < 1) return '';
    const speed = gain / hours;
    const eta = latest.time + (100 - end.pct) / speed * hour;
    const rate = speed.toFixed(1) + ' pts/hr';
    if (eta >= end.reset || eta <= now) return rate;
    const minutes = Math.ceil((eta - now) / 60000);
    const time = minutes < 60 ? minutes + 'm' : (minutes / 60).toFixed(1) + 'h';
    return rate + ' · Estimated limit in ' + time;
  }

  function pace(data, now) {
    const week = data.sevenDay;
    const left = Date.parse(week?.resetAt) - now;
    if (!week?.available || !(left > 0 && left <= 168 * hour)) return '';
    const elapsed = Math.floor(100 * (1 - left / (168 * hour)));
    return Math.round(week.pct) + '% used · ' + elapsed + '% of week elapsed';
  }

  return { names, sample, retain, append, outlook, pace };
})();
