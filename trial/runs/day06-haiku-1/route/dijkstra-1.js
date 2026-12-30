function method(example, settings, record, random) {
  const names = example.places.map(p => p.name);
  const adj = {};
  for (const n of names) adj[n] = [];
  for (const [a, b, len] of example.roads) {
    adj[a].push([b, len]);
    adj[b].push([a, len]);
  }

  const dist = {};
  const pred = {};
  const settled = {};
  for (const n of names) {
    dist[n] = Infinity;
    pred[n] = null;
    settled[n] = false;
  }
  dist[example.from] = 0;

  let count = 0;
  let current = example.from;

  while (true) {
    settled[current] = true;
    count++;
    record("check", { place: current, distance: dist[current] }, count);

    if (current === example.to) break;

    for (const [r, len] of adj[current]) {
      if (settled[r]) continue;
      const cand = dist[current] + len;
      if (cand < dist[r]) {
        dist[r] = cand;
        pred[r] = current;
      }
    }

    let best = null;
    for (const n of names) {
      if (!settled[n] && dist[n] < Infinity && (best === null || dist[n] < dist[best])) {
        best = n;
      }
    }
    if (best === null) break;
    current = best;
  }

  const route = [];
  let x = example.to;
  while (x !== null) {
    route.unshift(x);
    x = pred[x];
  }

  const facts = { route: route, length: dist[example.to] };
  record("finish", facts, count);
  return facts;
}
