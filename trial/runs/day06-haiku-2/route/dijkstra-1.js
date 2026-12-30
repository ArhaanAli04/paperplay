function method(example, settings, record, random) {
  const names = example.places.map(p => p.name);
  const adj = new Map();
  for (const n of names) adj.set(n, []);
  for (const [a, b, len] of example.roads) {
    adj.get(a).push([b, len]);
    adj.get(b).push([a, len]);
  }

  const start = example.from;
  const end = example.to;
  const dist = new Map();
  const prev = new Map();
  const settled = new Set();
  dist.set(start, 0);

  let count = 0;
  while (true) {
    // Pick the unsettled place with the smallest known distance.
    let best = null;
    for (const n of names) {
      if (settled.has(n) || !dist.has(n)) continue;
      if (best === null || dist.get(n) < dist.get(best)) best = n;
    }
    if (best === null) break; // no further place reachable

    settled.add(best);
    count++;
    record("check", { place: best, distance: dist.get(best) }, count);

    if (best === end) break;

    const d = dist.get(best);
    for (const [m, len] of adj.get(best)) {
      if (settled.has(m)) continue;
      const nd = d + len;
      if (!dist.has(m) || nd < dist.get(m)) {
        dist.set(m, nd);
        prev.set(m, best);
      }
    }
  }

  // Trace the route back from the end to the start.
  const route = [];
  let cur = end;
  route.unshift(cur);
  while (cur !== start) {
    cur = prev.get(cur);
    route.unshift(cur);
  }

  const result = { route, length: dist.get(end) };
  record("finish", result, count);
  return result;
}
