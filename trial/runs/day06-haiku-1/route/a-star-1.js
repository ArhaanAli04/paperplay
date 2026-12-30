function method(example, settings, record, random) {
  // Index places and build an undirected adjacency list (roads run both ways).
  const pos = {};
  for (const p of example.places) pos[p.name] = p;

  const adj = {};
  for (const p of example.places) adj[p.name] = [];
  for (const [a, b, len] of example.roads) {
    adj[a].push([b, len]);
    adj[b].push([a, len]);
  }

  const start = example.from;
  const goal = example.to;

  // Straight-line estimate of the remaining distance to the goal.
  const h = (n) => Math.hypot(pos[n].x - pos[goal].x, pos[n].y - pos[goal].y);

  const g = {};          // cheapest known cost from start
  const prev = {};       // predecessor pointers
  const closed = new Set();
  const open = [];       // open nodes (no duplicates)

  g[start] = 0;
  open.push(start);

  let count = 0;

  while (open.length > 0) {
    // Select the open node with the smallest f = g + h; ties keep the earliest.
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const a = open[i];
      const b = open[bi];
      if (g[a] + h(a) < g[b] + h(b)) bi = i;
    }
    const n = open.splice(bi, 1)[0];

    // Settle n: it will not be looked at again.
    closed.add(n);
    count++;
    record("check", { place: n, distance: g[n] }, count);

    if (n === goal) break;

    for (const [m, c] of adj[n]) {
      const ng = g[n] + c;
      if (g[m] === undefined || ng < g[m]) {
        g[m] = ng;
        prev[m] = n;
        if (closed.has(m)) closed.delete(m); // reopen if its cost was lowered
        if (!open.includes(m)) open.push(m);
      }
    }
  }

  let route = [];
  let length = null;
  if (g[goal] !== undefined && closed.has(goal)) {
    let cur = goal;
    while (cur !== undefined) {
      route.push(cur);
      cur = prev[cur];
    }
    route.reverse();
    length = g[goal];
  }

  const facts = { route, length };
  record("finish", facts, count);
  return facts;
}
