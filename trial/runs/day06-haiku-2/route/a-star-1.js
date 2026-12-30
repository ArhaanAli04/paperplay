function method(example, settings, record, random) {
  // Index places by name and build an undirected adjacency list.
  const pos = {};
  for (const p of example.places) pos[p.name] = p;

  const adj = {};
  for (const p of example.places) adj[p.name] = [];
  for (const [a, b, len] of example.roads) {
    adj[a].push([b, len]);
    adj[b].push([a, len]);
  }

  const goal = example.to;
  // Admissible and consistent estimate: straight-line distance to the goal.
  const h = (n) => Math.hypot(pos[n].x - pos[goal].x, pos[n].y - pos[goal].y);

  const g = {};          // best known cost from start
  const pred = {};       // predecessor on best known route
  const open = new Set();
  const closed = new Set();

  g[example.from] = 0;
  open.add(example.from);

  let count = 0;
  let reached = false;

  while (open.size > 0) {
    // Select open node with smallest f = g + h; ties go to the goal, else first in insertion order.
    let best = null;
    let bestF = Infinity;
    for (const n of open) {
      const f = g[n] + h(n);
      if (best === null || f < bestF || (f === bestF && n === goal && best !== goal)) {
        best = n;
        bestF = f;
      }
    }

    // Settle the chosen place.
    open.delete(best);
    closed.add(best);
    count++;
    record("check", { place: best, distance: g[best] }, count);

    if (best === goal) {
      reached = true;
      break;
    }

    // Expand successors that are not yet settled.
    for (const [m, c] of adj[best]) {
      if (closed.has(m)) continue;
      const gNew = g[best] + c;
      if (g[m] === undefined || gNew < g[m]) {
        g[m] = gNew;
        pred[m] = best;
        open.add(m);
      }
    }
  }

  let route = [];
  let length = Infinity;
  if (reached) {
    let cur = goal;
    while (cur !== undefined) {
      route.push(cur);
      cur = pred[cur];
    }
    route.reverse();
    length = g[goal];
  }

  const facts = { route, length };
  record("finish", facts, count);
  return facts;
}
